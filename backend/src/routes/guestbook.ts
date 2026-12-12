// 방명록 (공동작업규칙 4절 2026-12-09 배분 최성원, button_action.md 8-13). Types in /api/guestbook.ts.
// guestbookRouter is mounted at /api/blogs/:userId/guestbook (anyone's blog) and manageGuestbookRouter at
// /api/manage/guestbook (방명록 관리 · 휴지통 of my blog). Deleting only records deleted_at; 영구 삭제 is from the trash.
import { refuseSanctioned } from "../http/sanctions";
import { Router, type RequestHandler } from "express";
import { env } from "cloudflare:workers";
import type { GuestbookDeleted, ManageGuestbookChanged } from "@api/guestbook";
import { optionalUser, requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { blogNotFound } from "./blog-profile-schema";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { caughtBy } from "./spam-filters-schema";
import { parseBlogUserId } from "./tags-schema";
import { refuseBanned } from "./moderation";
import {
  GuestbookBody, ManageGuestbookIds, canWriteGuestbook, guestbookClosed, guestbookNotFound, parseGuestbookId, parseManageQuery, toGuestbookEntry, toManageEntry, toPage,
  GUESTBOOK_PAGE_SIZE, type GuestbookRow,
} from "./guestbook-schema";

const ROW = `SELECT g.id, g.blog_id, g.user_id, u.nickname, u.login_id, g.text, g.created_at, g.deleted_at
  FROM guestbook g LEFT JOIN users u ON u.id = g.user_id`;

const TRASH_ONE = "UPDATE guestbook SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), deleted_by = ? WHERE id = ? AND deleted_at IS NULL";

const blogOf = (req: { params: unknown }) => parseBlogUserId(String((req.params as { userId?: string }).userId));

async function requireBlog(blogId: string): Promise<void> {
  const found = await env.DB.prepare("SELECT 1 AS ok FROM users WHERE id = ?").bind(blogId).first();
  if (!found) throw blogNotFound();
}

export const guestbookRouter = Router({ mergeParams: true });

/** 방명록 보기: anyone, newest first. */
guestbookRouter.get("/", async (req, res) => {
  const blogId = blogOf(req);
  const viewer = optionalUser(res);
  const cursor = cursorParam(req.query.cursor);
  await requireBlog(blogId);
  const before = cursor ? "AND (g.created_at, g.id) < (?, ?)" : "";
  const { results } = await env.DB.prepare(
    `${ROW} WHERE g.blog_id = ? AND g.deleted_at IS NULL ${before} ORDER BY g.created_at DESC, g.id DESC LIMIT ?`,
  )
    .bind(blogId, ...(cursor ? [cursor.at, cursor.id] : []), GUESTBOOK_PAGE_SIZE + 1)
    .all<GuestbookRow>();
  const { items, nextCursor } = toPage(results, (row) => toGuestbookEntry(row, viewer));
  ok(res, items, { nextCursor });
});

/** 방명록 쓰기: signed in, and allowed by the owner's 방명록 작성 권한 (comments.guestbookAudience). */
guestbookRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  const blogId = blogOf(req);
  const { text } = parseInput(GuestbookBody, req.body);
  await refuseBanned(text); // 금칙어(#436)
  const [blog, writer, settings, follows, filters] = await env.DB.batch([
    env.DB.prepare("SELECT 1 AS ok FROM users WHERE id = ?").bind(blogId),
    env.DB.prepare("SELECT nickname, login_id FROM users WHERE id = ?").bind(me),
    // blog_settings and neighbors are other areas' tables, read only.
    env.DB.prepare("SELECT settings FROM blog_settings WHERE user_id = ?").bind(blogId),
    env.DB.prepare(
      `SELECT EXISTS (SELECT 1 FROM neighbors WHERE user_id = ?1 AND target_id = ?2) AS viewer_follows,
              EXISTS (SELECT 1 FROM neighbors WHERE user_id = ?2 AND target_id = ?1) AS owner_follows`,
    ).bind(me, blogId),
    // 스팸 필터 (#329 ②): the same lists as comments (유저 시나리오 B 스팸 필터 문제 3).
    env.DB.prepare("SELECT filters FROM comment_spam_filters WHERE user_id = ?").bind(blogId),
  ]);
  if (!blog.results.length) throw blogNotFound();
  const saved = (settings.results as { settings: string }[])[0];
  const { guestbookAudience, spamToTrash } = withDefaults(saved ? (JSON.parse(saved.settings) as SavedSettings) : null).comments;
  const f = (follows.results as { viewer_follows: number; owner_follows: number }[])[0];
  if (!canWriteGuestbook(guestbookAudience, me, blogId, { viewerFollows: f?.viewer_follows === 1, ownerFollows: f?.owner_follows === 1 })) {
    throw guestbookClosed();
  }
  const who = (writer.results[0] ?? { nickname: null, login_id: null }) as { nickname: string | null; login_id: string | null };
  const row: GuestbookRow = { id: crypto.randomUUID(), blog_id: blogId, user_id: me, ...who, text, created_at: new Date().toISOString(), deleted_at: null };
  // A caught entry goes straight to the owner's 방명록 휴지통 (deleted_by = the owner), like a caught comment; the writer
  // still gets the usual answer, so a spammer cannot tell.
  const spam = caughtBy(spamToTrash, blogId, me, (filters.results as { filters: string }[])[0]?.filters, { text, ip: req.get("cf-connecting-ip") ?? null, writer: who });
  const trashed = spam.length > 0 ? row.created_at : null;
  const insert = env.DB.prepare(
    "INSERT INTO guestbook (id, blog_id, user_id, text, created_at, deleted_at, deleted_by) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)",
  ).bind(row.id, blogId, me, text, row.created_at, trashed, trashed ? blogId : null, blogId);
  if (!(await saveOnce(res, [insert], toGuestbookEntry(row, me)))) throw blogNotFound();
});

/** 방명록 지우기: the writer or the blog owner. It goes to the owner's 방명록 휴지통. */
guestbookRouter.delete("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const blogId = blogOf(req);
  const id = parseGuestbookId(String(req.params.id));
  const row = await env.DB.prepare("SELECT user_id, blog_id FROM guestbook WHERE id = ? AND blog_id = ? AND deleted_at IS NULL")
    .bind(id, blogId)
    .first<{ user_id: string; blog_id: string }>();
  if (!row) throw guestbookNotFound();
  if (row.user_id !== me && row.blog_id !== me) throw new ApiError(403, "FORBIDDEN", "내가 쓴 방명록이나 내 블로그의 방명록만 지울 수 있어요.");
  const data: GuestbookDeleted = { deleted: true };
  const trash = env.DB.prepare(TRASH_ONE).bind(me, id);
  if (!(await saveOnce(res, [trash], data))) throw guestbookNotFound();
});

export const manageGuestbookRouter = Router();

/** 방명록 관리 · 휴지통: my blog's entries. */
manageGuestbookRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const { trash, q } = parseManageQuery(req.query as Record<string, unknown>);
  const cursor = cursorParam(req.query.cursor);
  const where = [
    "g.blog_id = ?",
    trash ? "g.deleted_at IS NOT NULL" : "g.deleted_at IS NULL",
    ...(q ? ["instr(lower(g.text), lower(?)) > 0"] : []),
    ...(cursor ? ["(g.created_at, g.id) < (?, ?)"] : []),
  ].join(" AND ");
  const { results } = await env.DB.prepare(`${ROW} WHERE ${where} ORDER BY g.created_at DESC, g.id DESC LIMIT ?`)
    .bind(me, ...(q ? [q] : []), ...(cursor ? [cursor.at, cursor.id] : []), GUESTBOOK_PAGE_SIZE + 1)
    .all<GuestbookRow>();
  const { items, nextCursor } = toPage(results, toManageEntry);
  ok(res, items, { nextCursor });
});

type Change = { count: string; write: string; withMe: boolean };

/** Runs one change on the picked entries of my blog and answers how many rows changed (ids not mine or not in that state are skipped). */
function changeMine({ count, write, withMe }: Change): RequestHandler {
  return async (req, res) => {
    const me = requireUser(res);
    const { ids } = parseInput(ManageGuestbookIds, req.body);
    const marks = ids.map(() => "?").join(", ");
    const hit = await env.DB.prepare(`SELECT count(*) AS n FROM guestbook WHERE blog_id = ? AND ${count} AND id IN (${marks})`)
      .bind(me, ...ids)
      .first<{ n: number }>();
    const data: ManageGuestbookChanged = { changed: hit?.n ?? 0 };
    const sql = `${write} WHERE blog_id = ? AND ${count} AND id IN (${marks})`;
    // Nothing to change: answer 0 without remembering the key (saveOnce gives false when its last write changes no row).
    if (!(await saveOnce(res, [env.DB.prepare(sql).bind(...(withMe ? [me] : []), me, ...ids)], data))) ok(res, { changed: 0 } satisfies ManageGuestbookChanged);
  };
}

const LIVE = "deleted_at IS NULL";
const TRASHED = "deleted_at IS NOT NULL";
manageGuestbookRouter.post("/trash", idempotent, changeMine({ count: LIVE, write: "UPDATE guestbook SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), deleted_by = ?", withMe: true }));
manageGuestbookRouter.post("/restore", idempotent, changeMine({ count: TRASHED, write: "UPDATE guestbook SET deleted_at = NULL, deleted_by = NULL", withMe: false }));
manageGuestbookRouter.delete("/", idempotent, changeMine({ count: TRASHED, write: "DELETE FROM guestbook", withMe: false }));
