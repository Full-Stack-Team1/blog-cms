// 함께 쓰는 카테고리와 운영자 삭제 (button_action.md 1-3·10-15, 팀장 2026-12-16).
// A category stays one row per blog; the same name (case ignored) on any blog is one shared category. [직접입력] adds the
// name to my blog, which is enough for everyone to see it. An admin deletes a name from every blog at once, with a reason:
// its posts stay and become 카테고리 없음, and each author is told once when opening such a post.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { AdminCategories, AdminCategory, AdminCategoryDeleted, AdminCategoryRemoval, CategoryAdded, SharedCategories } from "@api/categories";
import { requireAdmin, requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { refuseSanctioned } from "../http/sanctions";
import { parseInput } from "../http/validate";
import { CATEGORY_MAX } from "./categories-schema";
import { refuseBanned } from "./moderation";
import { parsePostId, postNotFound } from "./posts-schema";
import { CategoryAddBody, CategoryDeleteBody } from "./shared-categories-schema";

/** Names the 발행 창 lists at most. */
const SHARED_MAX = 500;
const REMOVALS_SHOWN = 50;

/** Mounted at /api/categories, beside categoriesRouter. */
export const sharedCategoriesRouter = Router();

sharedCategoriesRouter.get("/shared", async (_req, res) => {
  requireUser(res);
  res.set("Cache-Control", "no-store");
  const { results } = await env.DB.prepare(
    "SELECT min(name) AS name FROM categories GROUP BY name COLLATE NOCASE ORDER BY count(*) DESC, min(created_at), name LIMIT ?",
  ).bind(SHARED_MAX).all<{ name: string }>();
  ok<SharedCategories>(res, { names: results.map((r) => r.name) });
});

const findMine = (userId: string, name: string) =>
  env.DB.prepare("SELECT id, name FROM categories WHERE user_id = ? AND name = ? COLLATE NOCASE ORDER BY parent_id IS NOT NULL, position LIMIT 1")
    .bind(userId, name)
    .first<CategoryAdded>();

sharedCategoriesRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { name } = parseInput(CategoryAddBody, req.body ?? {});
  const had = await findMine(me, name);
  if (had) return ok<CategoryAdded>(res, had);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  await refuseBanned(name); // 금칙어 (#436)
  const count = await env.DB.prepare("SELECT count(*) AS n FROM categories WHERE user_id = ?").bind(me).first<{ n: number }>();
  if ((count?.n ?? 0) >= CATEGORY_MAX) throw new ApiError(400, "VALIDATION_FAILED", `카테고리는 ${CATEGORY_MAX}개까지 만들 수 있어요.`);
  const added: CategoryAdded = { id: crypto.randomUUID(), name };
  const writes = [
    // The tree changed: a 카테고리 관리 screen opened before this must read it again (If-Match).
    env.DB.prepare(
      `INSERT INTO category_trees (user_id, revision) VALUES (?, 2)
       ON CONFLICT (user_id) DO UPDATE SET revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    ).bind(me),
    // Last: decides success. No row when the same name was added at the same moment.
    env.DB.prepare(
      `INSERT INTO categories (id, user_id, parent_id, name, position)
       SELECT ?1, ?2, NULL, ?3, coalesce((SELECT max(position) + 1 FROM categories WHERE user_id = ?2 AND parent_id IS NULL), 0)
        WHERE NOT EXISTS (SELECT 1 FROM categories WHERE user_id = ?2 AND name = ?3 COLLATE NOCASE)`,
    ).bind(added.id, me, name),
  ];
  if (await saveOnce<CategoryAdded>(res, writes, added, { status: 201 })) return;
  const now = await findMine(me, name);
  if (!now) throw new ApiError(409, "CONFLICT", "카테고리를 저장하지 못했어요. 다시 시도해 주세요.");
  ok<CategoryAdded>(res, now);
});

/** Mounted at /api/posts: [확인] on the notice. Only the author; nothing to forget is fine. */
export const categoryNoticeRouter = Router();

categoryNoticeRouter.delete("/:id/category-notice", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  await env.DB.prepare("DELETE FROM post_category_notices WHERE post_id = ? AND EXISTS (SELECT 1 FROM posts WHERE id = post_id AND author_id = ?)").bind(id, me).run();
  ok(res, null);
});

/** Mounted at /api/admin/categories. */
export const adminCategoriesRouter = Router();

adminCategoriesRouter.get("/", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const [items, removals] = await env.DB.batch([
    env.DB.prepare(
      `WITH c AS (
         SELECT c.*, row_number() OVER (PARTITION BY c.name COLLATE NOCASE ORDER BY c.created_at, c.rowid) AS nth,
                (SELECT count(*) FROM posts p WHERE p.author_id = c.user_id AND p.category_id = c.id AND p.deleted_at IS NULL) AS posts
           FROM categories c)
       SELECT min(c.name) AS name, count(DISTINCT c.user_id) AS blogCount, sum(c.posts) AS postCount, min(c.created_at) AS createdAt,
              max(CASE WHEN c.nth = 1 THEN coalesce(u.nickname, u.login_id) END) AS createdByName
         FROM c LEFT JOIN users u ON u.id = c.user_id
        GROUP BY c.name COLLATE NOCASE ORDER BY createdAt DESC, name`,
    ),
    env.DB.prepare(
      `SELECT r.id, r.name, r.reason, r.post_count AS postCount, r.removed_at AS removedAt, coalesce(u.nickname, u.login_id) AS removedByName
         FROM category_removals r LEFT JOIN users u ON u.id = r.removed_by ORDER BY r.removed_at DESC LIMIT ?`,
    ).bind(REMOVALS_SHOWN),
  ]);
  ok<AdminCategories>(res, { items: (items?.results ?? []) as AdminCategory[], removals: (removals?.results ?? []) as AdminCategoryRemoval[] });
});

const IDS = "(SELECT id FROM categories WHERE name = ? COLLATE NOCASE)";

adminCategoriesRouter.post("/delete", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { name, reason } = parseInput(CategoryDeleteBody, req.body ?? {});
  const gone = () => new ApiError(404, "NOT_FOUND", "이미 지워졌거나 없는 카테고리예요.");
  const found = await env.DB.prepare(
    `SELECT count(*) AS blogs, (SELECT count(*) FROM posts WHERE deleted_at IS NULL AND category_id IN ${IDS}) AS posts FROM categories WHERE name = ? COLLATE NOCASE`,
  ).bind(name, name).first<{ blogs: number; posts: number }>();
  if (!found?.blogs) throw gone();
  const writes = [
    env.DB.prepare("INSERT INTO category_removals (id, name, reason, post_count, removed_by) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), name, reason, found.posts, me),
    // Each post's own spelling of the name; a post that lost a category before is told about the latest one only.
    env.DB.prepare(
      `INSERT INTO post_category_notices (post_id, name, reason)
       SELECT p.id, c.name, ? FROM posts p JOIN categories c ON c.id = p.category_id WHERE c.name = ? COLLATE NOCASE
       ON CONFLICT (post_id) DO UPDATE SET name = excluded.name, reason = excluded.reason, created_at = excluded.created_at`,
    ).bind(reason, name),
    env.DB.prepare(`UPDATE posts SET category_id = NULL WHERE category_id IN ${IDS}`).bind(name),
    // Sub-categories of a deleted one stay, as top-level ones at the end.
    env.DB.prepare(
      `UPDATE categories SET position = position + (SELECT count(*) FROM categories c WHERE c.user_id = categories.user_id), parent_id = NULL WHERE parent_id IN ${IDS}`,
    ).bind(name),
    env.DB.prepare(
      `UPDATE category_trees SET revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE user_id IN (SELECT user_id FROM categories WHERE name = ? COLLATE NOCASE)`,
    ).bind(name),
    // Last: no row when another admin just deleted it, and everything above is undone.
    env.DB.prepare("DELETE FROM categories WHERE name = ? COLLATE NOCASE").bind(name),
  ];
  if (!(await saveOnce<AdminCategoryDeleted>(res, writes, { postCount: found.posts }))) throw gone();
});
