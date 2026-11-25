// 알림 API, mounted at /api/notifications (button_action.md 8-9, 8-10). Only the signed-in user's own notifications.
// Writes need Idempotency-Key; notifications have no revision, so no If-Match. Writes answer { data: null }.
// Creating notifications (comment·like·neighbor) is feat/backend-notification-create.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { NotificationPage } from "@api/notifications";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { PAGE_SIZE, ReadBody, decodeCursor, toPage, type NotificationRow } from "./notifications-schema";

export const notificationsRouter = Router();

function userOf(res: Response): string {
  const userId: string | undefined = res.locals.userId;
  if (!userId) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return userId;
}

const COLUMNS = "id, kind, actor_id, post_id, created_at, read";

notificationsRouter.get("/", async (req, res) => {
  const userId = userOf(res);
  const cursor = decodeCursor(typeof req.query.cursor === "string" ? req.query.cursor : undefined);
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

/** Marks the given ids (or all) as read. Ids that are not mine or already read are skipped. */
notificationsRouter.post("/read", idempotent, async (req, res) => {
  const userId = userOf(res);
  const { ids } = parseInput(ReadBody, req.body ?? {});
  await bulk(
    res,
    ids
      ? env.DB.prepare(
          `UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0 AND id IN (${ids.map(() => "?").join(", ")})`,
        ).bind(userId, ...ids)
      : env.DB.prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0").bind(userId),
  );
});

/** 모두 삭제. */
notificationsRouter.delete("/", idempotent, async (_req, res) => {
  await bulk(res, env.DB.prepare("DELETE FROM notifications WHERE user_id = ?").bind(userOf(res)));
});

notificationsRouter.delete("/:id", idempotent, async (req, res) => {
  const write = env.DB.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?").bind(String(req.params.id), userOf(res));
  // Someone else's or a missing notification changes nothing: 404 without saying which.
  if (!(await saveOnce(res, [write], null))) throw new ApiError(404, "NOT_FOUND", "알림을 찾을 수 없습니다.");
});
