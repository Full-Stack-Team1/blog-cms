// 댓글 모음 API (button_action.md 8-5, #263), mounted at /api/me/comments. The 💬 page on my blog cover: comments and
// replies others left on my posts, newest first. meRouter (/api/me) only has "/", so this path does not overlap it.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { ok } from "../http/response";
import { MY_COMMENTS_PAGE_SIZE, toMyComments, type MyCommentRow } from "./comments-schema";

export const myCommentsRouter = Router();

/**
 * My published posts (any visibility: the author reads them all, 8-1) that are not in the trash; their live comments
 * written by someone else. posts·users are other areas' tables, read without foreign keys.
 */
myCommentsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const cursor = cursorParam(req.query.cursor);
  const before = cursor ? "AND (c.created_at, c.id) < (?, ?)" : "";
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.post_id, c.user_id, c.text, c.created_at, u.nickname, p.title AS post_title
       FROM comments c
       JOIN posts p ON p.id = c.post_id
       LEFT JOIN users u ON u.id = c.user_id
      WHERE p.author_id = ? AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
        AND c.deleted_at IS NULL AND c.user_id <> ? ${before}
      ORDER BY c.created_at DESC, c.id DESC LIMIT ?`,
  )
    .bind(me, me, ...(cursor ? [cursor.at, cursor.id] : []), MY_COMMENTS_PAGE_SIZE + 1)
    .all<MyCommentRow>();
  const { items, nextCursor } = toMyComments(results);
  ok(res, items, { nextCursor });
});
