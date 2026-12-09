// 회원 간 1:1 대화(DM) API (docs/dm-chat-design.md 4-2, 4-4). Mounted at /api/dm (dmRouter), /api/users (blockRouter,
// 회원 차단) and /api/admin/dm (adminDmRouter, role=admin). Every route needs sign-in; writes need Idempotency-Key.
// After a write is saved, the socket events go to the people's UserHub (realtime/notify.ts, 4-3).
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type {
  AdminDmMessagePage, AdminDmRoomPage, DmMessage, DmMessagePage, DmRoomPage, DmSocketEvent, DmUnread, DmUserSearch,
  OpenedDmRoom, SentDm,
} from "@api/dm";
import { requireAdmin, requireUser } from "../http/auth";
import { cursorParam, decodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { push, type Delivery } from "../realtime/notify";
import {
  AdminBlockBody, AdminDeleteBody, AdminRoomsQuery, OpenRoomBody, ROOM_PAGE_SIZE, ReadBody, SendBody, UserSearchQuery,
  USER_SEARCH_MAX, blockedBy, cardAllowed, isUserId, messageLimit, pairOf, previewOf, roomIdOf, sendTimes, startsWith,
  toAdminRoom, toAdminRoomPage, toMessage, toMessagePage, toRoom, toRoomPage, toUser, withinSendLimit,
  type AdminRoomRow, type MessageRow, type RoomRow, type UserRow,
} from "./dm-schema";

export const dmRouter = Router();
export const blockRouter = Router();
export const adminDmRouter = Router();

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/* ---------- SQL pieces (the signed-in user is bound once as me.id) ---------- */

const ME = "WITH me(id) AS (SELECT ?)";
const OTHER = "(CASE WHEN r.user_a_id = me.id THEN r.user_b_id ELSE r.user_a_id END)";
const MY_READ = "(CASE WHEN r.user_a_id = me.id THEN r.a_last_read_at ELSE r.b_last_read_at END)";
const MY_HIDDEN = "(CASE WHEN r.user_a_id = me.id THEN r.a_hidden_at ELSE r.b_hidden_at END)";
const ROOM_COLUMNS = `r.id, r.last_message_at, r.last_message_preview, r.admin_blocked,
  ${OTHER} AS o_id, o.nickname AS o_nickname, o.login_id AS o_login_id,
  (SELECT count(*) FROM dm_messages m WHERE m.room_id = r.id AND m.sender_id <> me.id AND m.created_at > COALESCE(${MY_READ}, '')) AS unread,
  EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = me.id AND blocked_id = ${OTHER}) AS i_blocked,
  EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = ${OTHER} AND blocked_id = me.id) AS they_blocked`;
const ROOM_FROM = `FROM me JOIN dm_rooms r ON me.id IN (r.user_a_id, r.user_b_id) LEFT JOIN users o ON o.id = ${OTHER}`;

/** Messages with what their post card needs (D5: read from the post every time). */
export const MESSAGE_SELECT = `SELECT m.id, m.room_id, m.sender_id, m.kind, m.body, m.post_id, m.created_at,
  p.id AS p_id, p.title AS p_title, p.plain_text AS p_text, p.status AS p_status, p.visibility AS p_visibility,
  p.deleted_at AS p_deleted, p.author_id AS p_author, p.cover_photo_id AS p_cover,
  pu.nickname AS pu_nickname, pu.login_id AS pu_login_id
  FROM dm_messages m LEFT JOIN posts p ON p.id = m.post_id LEFT JOIN users pu ON pu.id = p.author_id`;

const ADMIN_ROOM_SELECT = `SELECT r.id, r.last_message_at, r.admin_blocked, r.a_hidden_at, r.b_hidden_at, r.created_at,
  COALESCE(r.last_message_at, r.created_at) AS sort_at,
  r.user_a_id AS a_id, ua.nickname AS a_nickname, ua.login_id AS a_login_id,
  r.user_b_id AS b_id, ub.nickname AS b_nickname, ub.login_id AS b_login_id,
  (SELECT count(*) FROM dm_messages m WHERE m.room_id = r.id) AS message_count,
  EXISTS (SELECT 1 FROM reports p WHERE p.status = 'pending' AND ((p.target_type = 'dm_room' AND p.target_id = r.id) OR (p.target_type = 'dm_message' AND p.target_id IN (SELECT m.id FROM dm_messages m WHERE m.room_id = r.id)))) AS reported
  FROM dm_rooms r LEFT JOIN users ua ON ua.id = r.user_a_id LEFT JOIN users ub ON ub.id = r.user_b_id`;

const roomNotFound = () => new ApiError(404, "NOT_FOUND", "대화방을 찾을 수 없어요.");
const BLOCKED_MESSAGES = {
  admin: "운영자가 막은 대화방이라 메시지를 보낼 수 없어요.",
  me: "내가 차단한 사람에게는 메시지를 보낼 수 없어요. 차단을 풀면 보낼 수 있어요.",
  them: "상대가 메시지를 받지 않도록 설정했어요.",
} as const;

/** My room, or 403 when it is someone else's room and 404 when there is no such room (4-2). */
export async function memberRoom(me: string, roomId: string): Promise<RoomRow> {
  const row = await env.DB.prepare(`${ME} SELECT ${ROOM_COLUMNS} ${ROOM_FROM} WHERE r.id = ?`).bind(me, roomId).first<RoomRow>();
  if (row) return row;
  const exists = await env.DB.prepare("SELECT 1 FROM dm_rooms WHERE id = ?").bind(roomId).first();
  if (exists) throw new ApiError(403, "FORBIDDEN", "내 대화방이 아니에요.");
  throw roomNotFound();
}

/** All my unread messages (the badge, D9), from rooms I have not hidden. */
async function unreadTotal(userId: string): Promise<number> {
  const row = await env.DB.prepare(
    `${ME} SELECT count(*) AS n FROM me JOIN dm_rooms r ON me.id IN (r.user_a_id, r.user_b_id) JOIN dm_messages m ON m.room_id = r.id
     WHERE ${MY_HIDDEN} IS NULL AND m.sender_id <> me.id AND m.created_at > COALESCE(${MY_READ}, '')`,
  )
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** The "dm:unread:updated" event for one person and one room, with numbers read now. */
async function unreadEvent(userId: string, roomId: string): Promise<DmSocketEvent> {
  const [total, room] = await Promise.all([unreadTotal(userId), memberRoom(userId, roomId).catch(() => null)]);
  return { type: "dm:unread:updated", total, roomId, roomUnread: room?.unread ?? 0 };
}

/** Messages of one room, newest first from `before`, one past the page. */
export async function messagePage(roomId: string, before: unknown, limit: number) {
  const cursor = cursorParam(before);
  const stmt = cursor
    ? env.DB.prepare(`${MESSAGE_SELECT} WHERE m.room_id = ? AND (m.created_at, m.id) < (?, ?) ORDER BY m.created_at DESC, m.id DESC LIMIT ?`)
        .bind(roomId, cursor.at, cursor.id, limit + 1)
    : env.DB.prepare(`${MESSAGE_SELECT} WHERE m.room_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT ?`).bind(roomId, limit + 1);
  const { results } = await stmt.all<MessageRow>();
  return toMessagePage(results, limit);
}

const paramId = (value: unknown) => {
  const id = String(value ?? "");
  if (id === "" || id.length > 129) throw roomNotFound();
  return id;
};

/* ---------- 내 대화 ---------- */

dmRouter.get("/rooms", async (req, res) => {
  const me = requireUser(res);
  const cursor = cursorParam(req.query.cursor);
  const where = `WHERE ${MY_HIDDEN} IS NULL AND r.last_message_at IS NOT NULL${cursor ? " AND (r.last_message_at, r.id) < (?, ?)" : ""}`;
  const sql = `${ME} SELECT ${ROOM_COLUMNS} ${ROOM_FROM} ${where} ORDER BY r.last_message_at DESC, r.id DESC LIMIT ?`;
  const stmt = cursor ? env.DB.prepare(sql).bind(me, cursor.at, cursor.id, ROOM_PAGE_SIZE + 1) : env.DB.prepare(sql).bind(me, ROOM_PAGE_SIZE + 1);
  const { results } = await stmt.all<RoomRow>();
  const { items, nextCursor } = toRoomPage(results);
  const data: DmRoomPage = { items };
  ok(res, data, { nextCursor });
});

dmRouter.get("/unread", async (_req, res) => {
  const data: DmUnread = { total: await unreadTotal(requireUser(res)) };
  ok(res, data);
});

/** Finds or makes the room with this person (D1) and shows it in my list again if I had hidden it (D8). */
dmRouter.post("/rooms", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { targetUserId } = parseInput(OpenRoomBody, req.body ?? {});
  if (targetUserId === me) throw new ApiError(400, "VALIDATION_FAILED", "나에게는 메시지를 보낼 수 없어요.");
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(targetUserId).first();
  if (!target) throw new ApiError(404, "NOT_FOUND", "없는 회원이에요.");
  const { a, b } = pairOf(me, targetUserId);
  const id = roomIdOf(me, targetUserId);
  const data: OpenedDmRoom = { id };
  await saveOnce(res, [
    env.DB.prepare("INSERT INTO dm_rooms (id, user_a_id, user_b_id) VALUES (?, ?, ?) ON CONFLICT (user_a_id, user_b_id) DO NOTHING").bind(id, a, b),
    // Always matches the row, so the Idempotency-Key is remembered even when the room already existed.
    env.DB.prepare(
      `UPDATE dm_rooms SET a_hidden_at = CASE WHEN user_a_id = ? THEN NULL ELSE a_hidden_at END,
                           b_hidden_at = CASE WHEN user_b_id = ? THEN NULL ELSE b_hidden_at END WHERE id = ?`,
    ).bind(me, me, id),
  ], data);
});

dmRouter.get("/rooms/:id/messages", async (req, res) => {
  const me = requireUser(res);
  const roomId = paramId(req.params.id);
  const limit = messageLimit(req.query.limit);
  const room = await memberRoom(me, roomId);
  const [{ items, nextCursor }, read] = await Promise.all([
    messagePage(roomId, req.query.before, limit),
    env.DB.prepare("SELECT CASE WHEN user_a_id = ? THEN b_last_read_at ELSE a_last_read_at END AS at FROM dm_rooms WHERE id = ?")
      .bind(me, roomId)
      .first<{ at: string | null }>(),
  ]);
  const data: DmMessagePage = { room: toRoom(room), items, otherLastReadAt: read?.at ?? null };
  ok(res, data, { nextCursor });
});

/** Sends a text, or a post card followed by the first text (D2), with the checks of 4-4. */
dmRouter.post("/rooms/:id/messages", idempotent, async (req, res) => {
  const me = requireUser(res);
  const roomId = paramId(req.params.id);
  const { items } = parseInput(SendBody, req.body ?? {});
  const room = await memberRoom(me, roomId);
  const other = room.o_id;
  const blocked = blockedBy(room);
  if (blocked) throw new ApiError(403, "FORBIDDEN", BLOCKED_MESSAGES[blocked]);

  const recent = await env.DB.prepare(
    "SELECT count(*) AS n FROM dm_messages WHERE sender_id = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 seconds')",
  )
    .bind(me)
    .first<{ n: number }>();
  if (!withinSendLimit(recent?.n ?? 0, items.length)) {
    throw new ApiError(429, "TOO_MANY_REQUESTS", "메시지를 너무 빨리 보내고 있어요. 1분 뒤 다시 보내 주세요.");
  }

  const card = items[0].kind === "post" ? items[0] : null;
  let cardRow: MessageRow | null = null;
  if (card) {
    const post = await env.DB.prepare(
      `SELECT p.id AS p_id, p.title AS p_title, p.plain_text AS p_text, p.status AS p_status, p.visibility AS p_visibility,
              p.deleted_at AS p_deleted, p.author_id AS p_author, p.cover_photo_id AS p_cover, u.nickname AS pu_nickname, u.login_id AS pu_login_id
       FROM posts p LEFT JOIN users u ON u.id = p.author_id WHERE p.id = ?`,
    )
      .bind(card.postId)
      .first<Pick<MessageRow, "p_id" | "p_title" | "p_text" | "p_status" | "p_visibility" | "p_deleted" | "p_author" | "p_cover" | "pu_nickname" | "pu_login_id">>();
    const allowed = post && cardAllowed({ status: post.p_status ?? "", deleted_at: post.p_deleted, visibility: post.p_visibility ?? "private", author_id: post.p_author ?? "" }, other);
    if (!post || !allowed) throw new ApiError(404, "NOT_FOUND", "보낼 수 없는 글이에요. 받는 사람이 쓴 공개 글만 보낼 수 있어요.");
    cardRow = { id: "", room_id: roomId, sender_id: me, kind: "post", body: "", post_id: card.postId, created_at: "", ...post };
  }

  const times = sendTimes(items.length);
  const messages: DmMessage[] = items.map((item, i) => {
    const base = { id: crypto.randomUUID(), room_id: roomId, sender_id: me, created_at: times[i] };
    return item.kind === "post" && cardRow
      ? toMessage({ ...cardRow, ...base })
      : toMessage({ ...base, kind: "text", body: item.kind === "text" ? item.body : "", post_id: null, p_id: null, p_title: null, p_text: null, p_status: null, p_visibility: null, p_deleted: null, p_author: null, p_cover: null, pu_nickname: null, pu_login_id: null });
  });
  const lastAt = times[times.length - 1];
  const writes = messages.map((m) =>
    env.DB.prepare("INSERT INTO dm_messages (id, room_id, sender_id, kind, body, post_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(m.id, roomId, me, m.kind, m.body, m.post?.postId ?? null, m.at),
  );
  // Last write: the room line. It also re-checks the blocks, so a block made a moment ago undoes the whole send.
  writes.push(
    env.DB.prepare(
      `UPDATE dm_rooms SET last_message_at = ?, last_message_preview = ?, a_hidden_at = NULL, b_hidden_at = NULL,
         a_last_read_at = CASE WHEN user_a_id = ? THEN ? ELSE a_last_read_at END,
         b_last_read_at = CASE WHEN user_b_id = ? THEN ? ELSE b_last_read_at END
       WHERE id = ? AND admin_blocked = 0
         AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?))`,
    ).bind(lastAt, previewOf(items), me, lastAt, me, lastAt, roomId, me, other, other, me),
  );
  const data: SentDm = { items: messages };
  if (!(await saveOnce(res, writes, data, { status: 201 }))) throw new ApiError(403, "FORBIDDEN", "지금은 이 대화방에 메시지를 보낼 수 없어요.");

  const created: DmSocketEvent[] = messages.map((message) => ({ type: "dm:message:created", roomId, message }));
  push(async (): Promise<Delivery[]> => [
    { userId: me, events: created },
    { userId: other, events: [...created, await unreadEvent(other, roomId)] },
  ]);
});

/** Raises my read line to upTo (never past the newest message from the other person, never lowered). */
dmRouter.post("/rooms/:id/read", idempotent, async (req, res) => {
  const me = requireUser(res);
  const roomId = paramId(req.params.id);
  const { upTo } = parseInput(ReadBody, req.body ?? {});
  const room = await memberRoom(me, roomId);
  const newest = await env.DB.prepare("SELECT max(created_at) AS at FROM dm_messages WHERE room_id = ? AND sender_id <> ?")
    .bind(roomId, me)
    .first<{ at: string | null }>();
  if (!newest?.at) return ok(res, null);
  const line = upTo < newest.at ? upTo : newest.at;
  await saveOnce(res, [
    env.DB.prepare(
      `UPDATE dm_rooms SET
         a_last_read_at = CASE WHEN user_a_id = ? AND (a_last_read_at IS NULL OR a_last_read_at < ?) THEN ? ELSE a_last_read_at END,
         b_last_read_at = CASE WHEN user_b_id = ? AND (b_last_read_at IS NULL OR b_last_read_at < ?) THEN ? ELSE b_last_read_at END
       WHERE id = ?`,
    ).bind(me, line, line, me, line, line, roomId),
  ], null);
  push(async () => [
    { userId: room.o_id, events: [{ type: "dm:message:read", roomId, readerId: me, upTo: line }] },
    { userId: me, events: [await unreadEvent(me, roomId)] },
  ]);
});

/** D8: removes the room from my list only. A new message brings it back; the other person keeps everything. */
dmRouter.post("/rooms/:id/hide", idempotent, async (req, res) => {
  const me = requireUser(res);
  const roomId = paramId(req.params.id);
  await memberRoom(me, roomId);
  await saveOnce(res, [
    env.DB.prepare(
      `UPDATE dm_rooms SET a_hidden_at = CASE WHEN user_a_id = ? THEN ${NOW} ELSE a_hidden_at END,
                           b_hidden_at = CASE WHEN user_b_id = ? THEN ${NOW} ELSE b_hidden_at END WHERE id = ?`,
    ).bind(me, me, roomId),
  ], null);
  push(async () => [{ userId: me, events: [{ type: "dm:room:updated", roomId }, await unreadEvent(me, roomId)] }]);
});

/** 받는 사람 찾기 (R4): nickname or 아이디 starting with q; not me, not people who blocked me. */
dmRouter.get("/users", async (req, res) => {
  const me = requireUser(res);
  const { q } = parseInput(UserSearchQuery, { q: req.query.q });
  const pattern = startsWith(q);
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.nickname, u.login_id FROM users u
     WHERE u.id <> ? AND (u.nickname LIKE ? ESCAPE '\\' OR u.login_id LIKE ? ESCAPE '\\')
       AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = u.id AND blocked_id = ?)
     ORDER BY u.nickname, u.id LIMIT ?`,
  )
    .bind(me, pattern, pattern.toLowerCase(), me, USER_SEARCH_MAX)
    .all<UserRow>();
  const data: DmUserSearch = { items: results.map(toUser) };
  ok(res, data);
});

/* ---------- 회원 차단 (R1): /api/users/:id/block ---------- */

async function blockTarget(res: Response, value: unknown): Promise<{ me: string; target: string }> {
  const me = requireUser(res);
  const target = String(value ?? "");
  if (!isUserId(target)) throw new ApiError(404, "NOT_FOUND", "없는 회원이에요.");
  if (target === me) throw new ApiError(400, "VALIDATION_FAILED", "나 자신은 차단할 수 없어요.");
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE id = ?").bind(target).first();
  if (!exists) throw new ApiError(404, "NOT_FOUND", "없는 회원이에요.");
  return { me, target };
}

/** Both people's open screens reload the room so the send box shows the block at once. */
function pushRoomUpdated(a: string, b: string): void {
  const roomId = roomIdOf(a, b);
  push(() => [a, b].map((userId) => ({ userId, events: [{ type: "dm:room:updated", roomId }] })));
}

blockRouter.put("/:id/block", idempotent, async (req, res) => {
  const { me, target } = await blockTarget(res, req.params.id);
  const saved = await saveOnce(res, [
    env.DB.prepare("INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)").bind(me, target),
  ], null);
  // Already blocked: nothing changed, still a success.
  if (!saved) return ok(res, null);
  pushRoomUpdated(me, target);
});

blockRouter.delete("/:id/block", idempotent, async (req, res) => {
  const { me, target } = await blockTarget(res, req.params.id);
  const saved = await saveOnce(res, [
    env.DB.prepare("DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").bind(me, target),
  ], null);
  if (!saved) return ok(res, null);
  pushRoomUpdated(me, target);
});

/* ---------- 운영자: /api/admin/dm (R11, 5장) ---------- */

async function adminRoom(roomId: string): Promise<AdminRoomRow> {
  const row = await env.DB.prepare(`${ADMIN_ROOM_SELECT} WHERE r.id = ?`).bind(roomId).first<AdminRoomRow>();
  if (!row) throw roomNotFound();
  return row;
}

const adminLog = (admin: string, roomId: string, action: string, reason: string | null) =>
  env.DB.prepare("INSERT INTO dm_admin_log (id, admin_id, room_id, action, reason) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), admin, roomId, action, reason);

/** 모든 대화방: tab=all, or flagged (신고됨·차단됨·삭제됨 중 하나라도). q = 두 사람 닉네임. */
adminDmRouter.get("/rooms", async (req, res) => {
  await requireAdmin(res, env.DB);
  const query = parseInput(AdminRoomsQuery, req.query);
  const cursor = decodeCursor(query.cursor);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (query.tab === "flagged") {
    where.push(`(r.admin_blocked = 1 OR (r.a_hidden_at IS NOT NULL AND r.b_hidden_at IS NOT NULL)
      OR EXISTS (SELECT 1 FROM reports p WHERE p.status = 'pending' AND ((p.target_type = 'dm_room' AND p.target_id = r.id) OR (p.target_type = 'dm_message' AND p.target_id IN (SELECT m.id FROM dm_messages m WHERE m.room_id = r.id)))))`);
  }
  if (query.q) {
    const like = `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push("(ua.nickname LIKE ? ESCAPE '\\' OR ub.nickname LIKE ? ESCAPE '\\')");
    binds.push(like, like);
  }
  if (cursor) {
    where.push("(COALESCE(r.last_message_at, r.created_at), r.id) < (?, ?)");
    binds.push(cursor.at, cursor.id);
  }
  const sql = `${ADMIN_ROOM_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY COALESCE(r.last_message_at, r.created_at) DESC, r.id DESC LIMIT ?`;
  const { results } = await env.DB.prepare(sql).bind(...binds, ROOM_PAGE_SIZE + 1).all<AdminRoomRow>();
  const { items, nextCursor } = toAdminRoomPage(results);
  const data: AdminDmRoomPage = { items };
  ok(res, data, { nextCursor });
});

/** 대화 전체 열람: read only (nobody's read line moves); every look is written to dm_admin_log as view. */
adminDmRouter.get("/rooms/:id/messages", async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const roomId = paramId(req.params.id);
  const room = await adminRoom(roomId);
  const [{ items, nextCursor }] = await Promise.all([
    messagePage(roomId, req.query.before, messageLimit(req.query.limit)),
    adminLog(admin, roomId, "view", null).run(),
  ]);
  const data: AdminDmMessagePage = { room: toAdminRoom(room), items };
  ok(res, data, { nextCursor });
});

adminDmRouter.post("/rooms/:id/block", idempotent, async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const roomId = paramId(req.params.id);
  const { blocked, reason } = parseInput(AdminBlockBody, req.body ?? {});
  const room = await adminRoom(roomId);
  const saved = await saveOnce(res, [
    adminLog(admin, roomId, blocked ? "block" : "unblock", reason),
    env.DB.prepare("UPDATE dm_rooms SET admin_blocked = ? WHERE id = ?").bind(blocked ? 1 : 0, roomId),
  ], null);
  if (!saved) throw roomNotFound();
  pushRoomUpdated(room.a_id, room.b_id);
});

/** 완전 삭제: the room and its messages go for good; the reports and the admin log stay. */
adminDmRouter.delete("/rooms/:id", idempotent, async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const roomId = paramId(req.params.id);
  const { reason } = parseInput(AdminDeleteBody, req.body ?? {});
  const room = await adminRoom(roomId);
  const saved = await saveOnce(res, [
    adminLog(admin, roomId, "delete", reason),
    env.DB.prepare("DELETE FROM dm_messages WHERE room_id = ?").bind(roomId),
    env.DB.prepare("DELETE FROM dm_rooms WHERE id = ?").bind(roomId),
  ], null);
  if (!saved) throw roomNotFound();
  pushRoomUpdated(room.a_id, room.b_id);
});

export { adminLog, adminRoom };
