// 카테고리 API, mounted at /api/categories (button_action.md 8-13 "카테고리 관리", 1-3 발행 창의 카테고리 상자).
// One categories row per category; category_trees keeps one revision per user for the whole tree (If-Match).
// [변경사항 저장] sends the whole tree, so a save writes every row it sent and deletes the ones it left out.
// A category that still has posts cannot be deleted (409); posts in the trash only lose their category (팀장 답 2026-12-03).
// GET /api/blogs/:userId/categories is any blog's category menu with post counts (8-5).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { BlogCategory, CategoryTree } from "@api/categories";
import { optionalUser, requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { CategoryTreeBody, newSince, removedIds, sentIds, toBlogCategories, toRows, toTree, type CategoryCount, type CategoryRow } from "./categories-schema";
import { listedSql, readableValues } from "./posts-schema";
import { parseBlogUserId } from "./tags-schema";

export const categoriesRouter = Router();

/**
 * Posts outside the trash (published, private or draft) in the categories being deleted (a JSON id list); any of them is a 409.
 * Binds the author and the list. Also a condition of the last write, so a post added after the check undoes the whole save.
 */
const LIVE_POSTS = "SELECT 1 FROM posts WHERE author_id = ? AND deleted_at IS NULL AND category_id IN (SELECT value FROM json_each(?))";

async function hasLivePosts(userId: string, removed: string): Promise<boolean> {
  return (await env.DB.prepare(`${LIVE_POSTS} LIMIT 1`).bind(userId, removed).first()) !== null;
}

const categoryInUse = () =>
  new ApiError(409, "CONFLICT", "글이 있는 카테고리는 삭제할 수 없어요. 글을 다른 카테고리로 옮긴 뒤 다시 저장해 주세요.");

/** A user who never saved has an empty tree at revision 1 (no category_trees row yet). */
const FIRST_REVISION = 1;

async function load(userId: string): Promise<{ rows: CategoryRow[]; revision: number; saved: boolean }> {
  const [rows, tree] = await env.DB.batch([
    env.DB.prepare("SELECT id, parent_id AS parentId, name, position FROM categories WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT revision FROM category_trees WHERE user_id = ?").bind(userId),
  ]);
  const revision = (tree?.results[0] as { revision: number } | undefined)?.revision;
  return { rows: (rows?.results ?? []) as CategoryRow[], revision: revision ?? FIRST_REVISION, saved: revision !== undefined };
}

/** 내 카테고리 (발행 창 카테고리 상자, 블로그 관리 > 카테고리). */
categoriesRouter.get("/", async (_req, res) => {
  const { rows, revision } = await load(requireUser(res));
  ok(res, toTree(rows), { revision });
});

/** [변경사항 저장]: the whole tree in order. New categories get an id; ids left out are deleted. */
categoriesRouter.put("/", idempotent, async (req, res) => {
  const userId = requireUser(res);
  const expected = parseIfMatch(req.get("If-Match"));
  const body = parseInput(CategoryTreeBody, req.body);
  const current = await load(userId);
  if (current.revision !== expected) throw revisionConflict(current.revision);

  const mine = new Set(current.rows.map((row) => row.id));
  if (sentIds(body.tree).some((id) => !mine.has(id))) throw new ApiError(400, "VALIDATION_FAILED", "없는 카테고리가 들어 있어요.");

  const { tree, rows } = toRows(body.tree, () => crypto.randomUUID());
  // Deleted categories as one JSON value (D1 allows 100 values per query).
  const removed = JSON.stringify(removedIds(current.rows, rows));
  if (await hasLivePosts(userId, removed)) throw categoryInUse();

  const writes = [
    // Every sent row, inserted or moved/renamed. The rows travel as one JSON value (D1 allows 100 values per query).
    // Only this user's rows are updated; a sent id was checked above, this guards the moment between.
    env.DB.prepare(
      `INSERT INTO categories (id, user_id, parent_id, name, position)
       SELECT json_extract(value, '$.id'), ?, json_extract(value, '$.parentId'), json_extract(value, '$.name'), json_extract(value, '$.position')
         FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET parent_id = excluded.parent_id, name = excluded.name, position = excluded.position
       WHERE categories.user_id = excluded.user_id`,
    ).bind(userId, JSON.stringify(rows)),
    // Posts in the trash lose a deleted category, so a restored post never points at a missing one.
    env.DB.prepare(
      "UPDATE posts SET category_id = NULL WHERE author_id = ? AND deleted_at IS NOT NULL AND category_id IN (SELECT value FROM json_each(?))",
    ).bind(userId, removed),
    // Categories left out of the tree (checked above, and again by the last write).
    env.DB.prepare("DELETE FROM categories WHERE user_id = ? AND id NOT IN (SELECT value FROM json_each(?))").bind(
      userId,
      JSON.stringify(rows.map((row) => row.id)),
    ),
    // Last: decides success. A stale If-Match, or a post that went into a deleted category after the check,
    // changes no row, so saveOnce undoes the writes above. A first save deletes nothing, so it needs no post check.
    current.saved
      ? env.DB.prepare(
          `UPDATE category_trees SET revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE user_id = ? AND revision = ? AND NOT EXISTS (${LIVE_POSTS})`,
        ).bind(userId, expected, userId, removed)
      : env.DB.prepare("INSERT INTO category_trees (user_id, revision) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING").bind(userId, expected + 1),
  ];

  if (await saveOnce<CategoryTree>(res, writes, tree, { revision: expected + 1 })) return;
  // A post went into a deleted category after the check above, or someone saved between our read and write.
  if (await hasLivePosts(userId, removed)) throw categoryInUse();
  throw revisionConflict((await load(userId)).revision);
});

/** Mounted at /api/blogs/:userId/categories, so the router needs the parent's :userId. */
export const blogCategoriesRouter = Router({ mergeParams: true });

/** 블로그 카테고리 창·왼쪽 메뉴. The owner counts every published post; others the posts they may read (8-1, #245)
 * and 보호 posts, whose titles the blog list shows (#254). No sign-in needed. */
blogCategoriesRouter.get("/", async (req, res) => {
  const userId = parseBlogUserId(String((req.params as { userId?: string }).userId));
  const viewer = optionalUser(res);
  // The owner's 카테고리 설정 decides the red N: how many days back, or none (#100). Never saved: the starting values.
  const saved = await env.DB.prepare("SELECT settings FROM blog_settings WHERE user_id = ?").bind(userId).first<{ settings: string }>();
  const since = newSince(withDefaults(saved ? (JSON.parse(saved.settings) as SavedSettings) : null).category, Date.now());
  const [rows, counts] = await env.DB.batch([
    env.DB.prepare("SELECT id, parent_id AS parentId, name, position FROM categories WHERE user_id = ?").bind(userId),
    env.DB.prepare(
      `SELECT category_id AS id, count(*) AS count, ${since === null ? "0" : "max(published_at >= ?)"} AS hasNew
         FROM posts p
        WHERE author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND category_id IS NOT NULL AND p.kind = 'post' AND ${listedSql("p")}
        GROUP BY category_id`,
    ).bind(...(since === null ? [userId] : [since, userId]), ...readableValues(viewer)),
  ]);
  const list = ((counts?.results ?? []) as { id: string; count: number; hasNew: number | null }[]).map(
    (c): CategoryCount => ({ id: c.id, count: c.count, hasNew: c.hasNew === 1 }),
  );
  const data: BlogCategory[] = toBlogCategories((rows?.results ?? []) as CategoryRow[], list);
  ok(res, data);
});
