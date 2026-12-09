// 책갈피(북마크) (button_action.md 8-14, 공동작업규칙 4절 2026-12-09 배분 최성원). Types in /api/bookmarks.ts.
// Mounted at /api/bookmarks. Only my own bookmarks: there is no way to see or change someone else's.
// Whether I bookmarked each post of a list comes with the ♡·💬 numbers (GET /api/post-counts, post-likes.ts).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { BookmarkState } from "@api/bookmarks";
import type { PostVisibility } from "@api/posts";
import { requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { canRead, parsePostId, postNotFound } from "./posts-schema";
import { BOOKMARK_EXCERPT, BOOKMARK_PAGE_SIZE, toBookmarkPage, type BookmarkRow } from "./bookmarks-schema";

const LIVE_POST = "p.status = 'PUBLISHED' AND p.deleted_at IS NULL";
/** The posts canRead lets the viewer read, as SQL (public or mine). Binds one value: the viewer. */
const READABLE = "(p.visibility = 'public' OR p.author_id = ?)";

export const bookmarksRouter = Router();

/** 책갈피 누르기: a post I can read (else the same 404 as a missing post). Twice is not an error. */
bookmarksRouter.put("/:postId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.postId), postNotFound);
  const post = await env.DB.prepare(`SELECT p.author_id, p.visibility FROM posts p WHERE p.id = ? AND ${LIVE_POST}`)
    .bind(id)
    .first<{ author_id: string; visibility: PostVisibility }>();
  if (!post || !canRead(post, me, false)) throw postNotFound();
  await env.DB.prepare("INSERT OR IGNORE INTO bookmarks (user_id, post_id) VALUES (?, ?)").bind(me, id).run();
  const data: BookmarkState = { bookmarked: true };
  ok(res, data);
});

/**
 * 책갈피 해제. Works whatever became of the post (trashed, made private): it only removes my own row, so a bookmark
 * that no longer shows can still be taken away. No bookmark is not an error either.
 */
bookmarksRouter.delete("/:postId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.postId), postNotFound);
  await env.DB.prepare("DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?").bind(me, id).run();
  const data: BookmarkState = { bookmarked: false };
  ok(res, data);
});

/** ☰ 북마크: my bookmarks of posts I can still read, newest bookmark first, 20 a page. */
bookmarksRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const cursor = cursorParam(req.query.cursor);
  const before = cursor ? "AND (b.created_at, b.post_id) < (?, ?)" : "";
  const { results } = await env.DB.prepare(
    `SELECT b.post_id, b.created_at AS bookmarked_at, p.author_id, u.nickname, u.login_id, p.title,
            substr(p.plain_text, 1, ${BOOKMARK_EXCERPT}) AS excerpt, p.cover_photo_id AS cover, p.visibility, p.published_at
       FROM bookmarks b
       JOIN posts p ON p.id = b.post_id
       LEFT JOIN users u ON u.id = p.author_id
      WHERE b.user_id = ? AND ${LIVE_POST} AND ${READABLE} ${before}
      ORDER BY b.created_at DESC, b.post_id DESC LIMIT ?`,
  )
    .bind(me, me, ...(cursor ? [cursor.at, cursor.id] : []), BOOKMARK_PAGE_SIZE + 1)
    .all<BookmarkRow>();
  const { items, nextCursor } = toBookmarkPage(results);
  ok(res, items, { nextCursor });
});
