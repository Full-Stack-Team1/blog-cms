// 댓글 관리·휴지통 API (#266, button_action.md 8-13), mounted at /api/manage/comments.
// The comments and replies on my posts (published, not in the trash, any visibility), mine included. The trash is what I
// deleted (deleted_by = me); a comment its writer or an admin deleted is not mine to bring back. No new table: the
// trash is comments.deleted_at·deleted_by (0013). Writes need Idempotency-Key and change all the ids or none.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { ManageCommentPage } from "@api/comments";
import { requireUser } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { commentNotFound } from "./comments-schema";
import {
  MANAGE_COMMENTS_PAGE_SIZE,
  ManageCommentIdsBody,
  parseManageCommentsQuery,
  reportPending,
  toManageComment,
  type ManageCommentRow,
} from "./manage-comments-schema";

export const manageCommentsRouter = Router();

/** My posts that are live: published and not in the trash. Binds: me. */
const MY_LIVE_POSTS = "SELECT id FROM posts WHERE author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL";
/** The picked ids, sent as one JSON value so 100 ids bind 1 value (D1 allows 100 per query). Binds: the JSON list. */
const PICKED = "SELECT value FROM json_each(?)";

/**
 * 목록. replyCount is what the owner sees under a first comment: live replies and the ones in my trash.
 * Binds: me (replyCount), me (posts), [me (trash)], [q].
 */
manageCommentsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const query = parseManageCommentsQuery(req.query as Record<string, unknown>);
  const where = ["p.author_id = ?", "p.status = 'PUBLISHED'", "p.deleted_at IS NULL"];
  const values: string[] = [me];
  if (query.trash) {
    where.push("c.deleted_at IS NOT NULL AND c.deleted_by = ?");
    values.push(me);
  } else where.push("c.deleted_at IS NULL");
  if (query.view === "comment") where.push("c.parent_id IS NULL");
  else if (query.view === "reply") where.push("c.parent_id IS NOT NULL");
  // instr, not LIKE: D1 rejects a LIKE pattern over 50 bytes (#272), and % · _ stay letters.
  if (query.q !== undefined) {
    where.push("instr(lower(c.text), lower(?)) > 0");
    values.push(query.q);
  }
  const filter = where.join(" AND ");
  const from = "FROM comments c JOIN posts p ON p.id = c.post_id";
  const [count, page] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n ${from} WHERE ${filter}`).bind(...values),
    env.DB.prepare(
      `SELECT c.id, c.post_id, p.title AS post_title, c.parent_id, c.user_id, u.nickname, c.text, c.created_at, c.deleted_at,
              CASE WHEN c.parent_id IS NULL THEN
                (SELECT count(*) FROM comments r WHERE r.parent_id = c.id AND (r.deleted_at IS NULL OR r.deleted_by = ?))
              ELSE 0 END AS reply_count
         ${from} LEFT JOIN users u ON u.id = c.user_id
        WHERE ${filter}
        ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
    ).bind(me, ...values, MANAGE_COMMENTS_PAGE_SIZE, (query.page - 1) * MANAGE_COMMENTS_PAGE_SIZE),
  ]);
  const data: ManageCommentPage = {
    items: ((page?.results ?? []) as ManageCommentRow[]).map(toManageComment),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page: query.page,
    pageSize: MANAGE_COMMENTS_PAGE_SIZE,
  };
  ok(res, data);
});

/** Picked comments on my live posts in the given state. Binds: the JSON list, me, then the state's own values. */
const picked = (state: string) => `id IN (${PICKED}) AND post_id IN (${MY_LIVE_POSTS}) AND ${state}`;
const LIVE = "deleted_at IS NULL";
/** In my trash. Binds: me. */
const MY_TRASH = "deleted_at IS NOT NULL AND deleted_by = ?";

/**
 * 휴지통으로 · 복구: one UPDATE whose WHERE also checks that every picked id is in the state, so one id that is not
 * (someone else's, missing, in the other state) changes no row, saveOnce undoes the batch and the answer is 404.
 */
manageCommentsRouter.post("/trash", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  const list = JSON.stringify(ids);
  const write = env.DB.prepare(
    `UPDATE comments SET deleted_at = ?, deleted_by = ?
      WHERE ${picked(LIVE)} AND (SELECT count(*) FROM comments WHERE ${picked(LIVE)}) = ?`,
  ).bind(new Date().toISOString(), me, list, me, list, me, ids.length);
  if (!(await saveOnce(res, [write], null))) throw commentNotFound();
});

// A restored comment is no longer a blocked one: spam goes too, so it leaves 차단된 글목록 (#329 ②).
manageCommentsRouter.post("/restore", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  const list = JSON.stringify(ids);
  const write = env.DB.prepare(
    `UPDATE comments SET deleted_at = NULL, deleted_by = NULL, spam = NULL
      WHERE ${picked(MY_TRASH)} AND (SELECT count(*) FROM comments WHERE ${picked(MY_TRASH)}) = ?`,
  ).bind(list, me, me, list, me, me, ids.length);
  if (!(await saveOnce(res, [write], null))) throw commentNotFound();
});

/**
 * 영구 삭제: the picked comments of my trash and, for a first comment, every reply under it (live or deleted by anyone:
 * without its first comment it would show nowhere), with their comment_likes. The last DELETE checks both rules, so
 * failing either undoes the likes too: every id in my trash (else 404), and no pending report on any of the rows (409).
 */
manageCommentsRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  const list = JSON.stringify(ids);
  const family = `id IN (${PICKED}) OR parent_id IN (${PICKED})`;
  const pending = `SELECT 1 FROM reports r WHERE r.status = 'pending' AND r.target_type = 'comment'
                      AND r.target_id IN (SELECT id FROM comments WHERE ${family})`;
  const likes = env.DB.prepare(`DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE ${family})`).bind(list, list);
  const rows = env.DB.prepare(
    `DELETE FROM comments
      WHERE (${family})
        AND (SELECT count(*) FROM comments WHERE ${picked(MY_TRASH)}) = ?
        AND NOT EXISTS (${pending})`,
  ).bind(list, list, list, me, me, ids.length, list, list);
  if (await saveOnce(res, [likes, rows], null)) return;
  // Nothing was deleted: tell a pending report apart from an id that is not in my trash.
  const blocked = await env.DB.prepare(
    `SELECT (SELECT count(*) FROM comments WHERE ${picked(MY_TRASH)}) = ? AND EXISTS (${pending}) AS hit`,
  )
    .bind(list, me, me, ids.length, list, list)
    .first<{ hit: number }>();
  throw blocked?.hit === 1 ? reportPending() : commentNotFound();
});
