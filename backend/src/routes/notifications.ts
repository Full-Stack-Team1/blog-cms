// 알림 API, mounted at /api/notifications (button_action.md 8-9, 8-10). Only the signed-in user's own notifications.
// Writes need Idempotency-Key; notifications have no revision, so no If-Match. Writes answer { data: null }.
// Notifications are made where the thing happens: comment in comments.ts (POST /api/posts/:postId/comments),
// neighbor in neighbors.ts. like waits for 글 공감.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { NotificationPage } from "@api/notifications";
import { requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { PAGE_SIZE, ReadBody, toPage, type NotificationRow } from "./notifications-schema";

export const notificationsRouter = Router();

const COLUMNS = "id, kind, actor_id, post_id, created_at, read";

notificationsRouter.get("/", async (req, res) => {
  const userId = requireUser(res);
  const cursor = cursorParam(req.query.cursor);
  const list = cursor
    ? env.DB.prepare(
        `SELECT ${COLUMNS} FROM notifications WHERE user_id = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?`,
      ).bind(userId, cursor.at, cursor.id, PAGE_SIZE + 1)
    : env.DB.prepare(`SELECT ${COLUMNS} FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`).bind(
        userId,
        PAGE_SIZE + 1,
      );
  const unread = env.DB.prepare("SELECT count(*) AS n FROM notifications WHERE user_id = ? AND read = 0").bind(userId);
  const [rows, count] = await env.DB.batch([list, unread]);
  const { items, nextCursor } = toPage(rows.results as unknown as NotificationRow[]);
  const data: NotificationPage = { items, unreadCount: (count.results[0] as { n: number }).n };
  ok(res, data, { nextCursor });
});

/**
 * Read-all and delete-all may change nothing (nothing unread, nothing left). That is still a success; only a write
 * that changed rows is remembered for its Idempotency-Key (saveOnce), and repeating it ends in the same state anyway.
 */
async function bulk(res: Response, write: D1PreparedStatement) {
  if (!(await saveOnce(res, [write], null))) ok(res, null);
}

/**
 * Marks the given ids (or all) as read. Ids that are not mine or already read are skipped.
 * The ids travel as one JSON value read by json_each, so the query binds 2 values however many ids there are
 * (D1 allows at most 100 bound values per query; one value per id broke at 100 ids).
 */
notificationsRouter.post("/read", idempotent, async (req, res) => {
  const userId = requireUser(res);
  const { ids } = parseInput(ReadBody, req.body ?? {});
  await bulk(
    res,
    ids
      ? env.DB.prepare(
          "UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0 AND id IN (SELECT value FROM json_each(?))",
        ).bind(userId, JSON.stringify(ids))
      : env.DB.prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0").bind(userId),
  );
});

/** 모두 삭제. */
notificationsRouter.delete("/", idempotent, async (_req, res) => {
  await bulk(res, env.DB.prepare("DELETE FROM notifications WHERE user_id = ?").bind(requireUser(res)));
});

notificationsRouter.delete("/:id", idempotent, async (req, res) => {
  const write = env.DB.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?").bind(String(req.params.id), requireUser(res));
  // Someone else's or a missing notification changes nothing: 404 without saying which.
  if (!(await saveOnce(res, [write], null))) throw new ApiError(404, "NOT_FOUND", "알림을 찾을 수 없습니다.");
});
