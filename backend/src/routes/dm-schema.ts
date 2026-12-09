// Inputs, row shapes and paging of the 1:1 대화(DM) API (docs/dm-chat-design.md 4-2, 4-4). No Workers imports, so it
// is unit-tested (test/dm-schema.test.ts).
import { z } from "zod";
import type { AdminDmRoom, DmBlockedBy, DmMessage, DmPostCard, DmRoomSummary, DmUser } from "@api/dm";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";

/** Rooms per page of my list. */
export const ROOM_PAGE_SIZE = 20;
/** Messages per page: 30 by default, 50 at most. */
export const MESSAGE_PAGE_DEFAULT = 30;
export const MESSAGE_PAGE_MAX = 50;
/** D7: one message is at most 1000 characters, and one person sends at most 10 messages a minute. */
export const MESSAGE_MAX = 1000;
export const SEND_PER_MINUTE = 10;
/** The list shows the start of the last message. */
export const PREVIEW_MAX = 100;
/** What the list says for a post card. */
export const POST_PREVIEW = "글을 보냈어요";
/** The start of the post body on a card (the screen clamps it to 3 lines, D4). */
export const EXCERPT_MAX = 200;
/** People search: 10 at most, 1–30 characters typed. */
export const USER_SEARCH_MAX = 10;
const ID_MAX = 64;
/** Ids made by the server or the users table: [A-Za-z0-9_-]{1,64}. */
const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

const Id = (what: string) => z.string().min(1, `${what} id가 비어 있습니다.`).max(ID_MAX, `${what} id가 올바르지 않습니다.`);
const Reason = z.string().trim().min(2, "사유를 2자 이상 써 주세요.").max(500, "사유는 500자까지 쓸 수 있습니다.");
const IsoTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, "시각 형식이 올바르지 않습니다.");

export const isUserId = (value: string) => USER_ID.test(value);

/* ---------- rooms ---------- */

/** D1: one room per pair, stored with the smaller id first. */
export function pairOf(me: string, other: string): { a: string; b: string } {
  return me < other ? { a: me, b: other } : { a: other, b: me };
}

/** The room id is made from the pair, so two "open" requests at once always land on the same room. ":" is never in a user id. */
export function roomIdOf(me: string, other: string): string {
  const { a, b } = pairOf(me, other);
  return `${a}:${b}`;
}

export const OpenRoomBody = z.strictObject({
  targetUserId: Id("상대").regex(USER_ID, "상대 id가 올바르지 않습니다."),
});

/* ---------- messages ---------- */

const TextItem = z.strictObject({
  kind: z.literal("text"),
  body: z
    .string()
    .refine((text) => text.trim().length > 0, "메시지를 입력해 주세요.")
    .refine((text) => text.length <= MESSAGE_MAX, `메시지는 ${MESSAGE_MAX}자까지 보낼 수 있습니다.`),
});
const PostItem = z.strictObject({ kind: z.literal("post"), postId: Id("글") });

/** D2: a text alone, or a post card followed by the first text. A card is never sent alone. */
export const SendBody = z.strictObject({
  items: z
    .array(z.discriminatedUnion("kind", [TextItem, PostItem]))
    .min(1, "보낼 메시지가 없습니다.")
    .max(2, "한 번에 글 카드 하나와 메시지 하나까지 보낼 수 있습니다.")
    .refine(
      // Empty or too long lists are already refused by min/max above; zod still runs this check on them.
      (items) => items.length === 0 || items.length > 2 || (items.length === 1 ? items[0].kind === "text" : items[0].kind === "post" && items[1].kind === "text"),
      "글 카드는 첫 메시지와 함께, 카드 → 메시지 순서로 보내 주세요.",
    ),
});
export type SendInput = z.infer<typeof SendBody>;

export const ReadBody = z.strictObject({ upTo: IsoTime });

/** ?limit= of the message list: 1–50, 30 when left out. */
export function messageLimit(value: unknown): number {
  if (value === undefined) return MESSAGE_PAGE_DEFAULT;
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > MESSAGE_PAGE_MAX) {
    throw new ApiError(400, "VALIDATION_FAILED", `limit은 1~${MESSAGE_PAGE_MAX} 사이로 보내 주세요.`);
  }
  return n;
}

/** The list line of what was sent last: the start of the last text, or "글을 보냈어요" when the last item is a card. */
export function previewOf(items: SendInput["items"]): string {
  const last = items[items.length - 1];
  return last.kind === "post" ? POST_PREVIEW : last.body.trim().replace(/\s+/g, " ").slice(0, PREVIEW_MAX);
}

/**
 * Message times of one send: the card first, then the text 1ms later, so the order never depends on the id.
 * Same text form as the tables' strftime('%Y-%m-%dT%H:%M:%fZ') default.
 */
export function sendTimes(count: number, now = Date.now()): string[] {
  return Array.from({ length: count }, (_, i) => new Date(now + i).toISOString());
}

/** D7: may this person send `count` more messages when `recent` were sent in the last minute? */
export const withinSendLimit = (recent: number, count: number) => recent + count <= SEND_PER_MINUTE;

/** The later of two read lines (the read line only moves forward). */
export function laterRead(current: string | null, next: string): string {
  return current !== null && current >= next ? current : next;
}

/* ---------- people ---------- */

export const UserSearchQuery = z.strictObject({
  q: z.string().trim().min(1, "찾을 닉네임이나 아이디를 입력해 주세요.").max(30, "검색어는 30자까지 쓸 수 있습니다."),
});

/**
 * Name search as SQL, one bind each (the search text). instr, not LIKE: D1 refuses a LIKE pattern over 50 bytes
 * (500 "LIKE or GLOB pattern too complex"), and q may be 30 Korean letters (90 bytes). instr takes % and _ as plain
 * letters, and lower() on both sides ignores ASCII case as LIKE did. A NULL column matches nothing.
 */
export const startsWithSql = (column: string) => `instr(lower(${column}), lower(?)) = 1`;
export const containsSql = (column: string) => `instr(lower(${column}), lower(?)) > 0`;

export interface UserRow {
  id: string;
  nickname: string | null;
  login_id: string | null;
}

/** avatarUrl stays null until #108 (블로그 프로필 수정, PATCH /api/blog) says where the photo is (design doc 8장). */
export const toUser = (row: UserRow): DmUser => ({ id: row.id, nickname: row.nickname, loginId: row.login_id, avatarUrl: null });

/* ---------- row → screen shapes ---------- */

export interface RoomRow {
  id: string;
  last_message_at: string | null;
  last_message_preview: string;
  admin_blocked: number;
  o_id: string;
  o_nickname: string | null;
  o_login_id: string | null;
  unread: number;
  i_blocked: number;
  they_blocked: number;
}

/** Who stops sending in this room; an operator block is shown first because neither person can lift it. */
export function blockedBy(row: Pick<RoomRow, "admin_blocked" | "i_blocked" | "they_blocked">): DmBlockedBy | null {
  if (row.admin_blocked === 1) return "admin";
  if (row.i_blocked === 1) return "me";
  if (row.they_blocked === 1) return "them";
  return null;
}

export const toRoom = (row: RoomRow): DmRoomSummary => ({
  id: row.id,
  other: toUser({ id: row.o_id, nickname: row.o_nickname, login_id: row.o_login_id }),
  lastMessageAt: row.last_message_at,
  lastMessagePreview: row.last_message_preview,
  unreadCount: row.unread,
  blockedBy: blockedBy(row),
});

/** Rooms are fetched one past the page; the extra row only says there is a next page. */
export function toRoomPage(rows: RoomRow[]): { items: DmRoomSummary[]; nextCursor: string | null } {
  const page = rows.slice(0, ROOM_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map(toRoom),
    nextCursor: rows.length > ROOM_PAGE_SIZE && last?.last_message_at ? encodeCursor({ at: last.last_message_at, id: last.id }) : null,
  };
}

export interface MessageRow {
  id: string;
  room_id: string;
  sender_id: string;
  kind: "text" | "post";
  body: string;
  post_id: string | null;
  created_at: string;
  p_id: string | null;
  p_title: string | null;
  p_text: string | null;
  p_status: string | null;
  p_visibility: string | null;
  p_deleted: string | null;
  p_author: string | null;
  p_cover: string | null;
  pu_nickname: string | null;
  pu_login_id: string | null;
}

/** D5: the card is read from the post every time; a draft, deleted or private post is "볼 수 없는 글이에요". */
export function postCard(row: MessageRow): DmPostCard | null {
  if (row.kind !== "post" || row.post_id === null) return null;
  if (row.p_id === null || row.p_status !== "PUBLISHED" || row.p_deleted !== null || row.p_visibility === "private" || row.p_author === null) {
    return { unavailable: true, postId: row.post_id };
  }
  return {
    unavailable: false,
    postId: row.p_id,
    title: row.p_title ?? "",
    excerpt: (row.p_text ?? "").replace(/\s+/g, " ").trim().slice(0, EXCERPT_MAX),
    coverUrl: row.p_cover ? `/api/media/${row.p_cover}` : null,
    author: toUser({ id: row.p_author, nickname: row.pu_nickname, login_id: row.pu_login_id }),
  };
}

export const toMessage = (row: MessageRow): DmMessage => ({
  id: row.id,
  roomId: row.room_id,
  senderId: row.sender_id,
  kind: row.kind,
  body: row.kind === "text" ? row.body : "",
  post: postCard(row),
  at: row.created_at,
});

/** Messages come newest first (one past the page); the screen gets them oldest first and a cursor for older ones. */
export function toMessagePage(rows: MessageRow[], limit: number): { items: DmMessage[]; nextCursor: string | null } {
  const page = rows.slice(0, limit);
  const oldest = page[page.length - 1];
  return {
    items: page.map(toMessage).reverse(),
    nextCursor: rows.length > limit && oldest ? encodeCursor({ at: oldest.created_at, id: oldest.id }) : null,
  };
}

/** Is a post a card may point at (4-4 rule 4): published, not deleted, not private, written by the person receiving it. */
export function cardAllowed(post: { status: string; deleted_at: string | null; visibility: string; author_id: string } | null, receiver: string): boolean {
  return post !== null && post.status === "PUBLISHED" && post.deleted_at === null && post.visibility !== "private" && post.author_id === receiver;
}

/* ---------- 운영자 ---------- */

export const AdminRoomsQuery = z.strictObject({
  tab: z.enum(["all", "flagged"], { message: "tab은 all 또는 flagged입니다." }).default("all"),
  q: z.string().trim().max(30, "검색어는 30자까지 쓸 수 있습니다.").optional(),
  cursor: z.string().optional(),
});

export const AdminBlockBody = z.strictObject({ blocked: z.boolean({ message: "blocked는 true 또는 false입니다." }), reason: Reason });
export const AdminDeleteBody = z.strictObject({ reason: Reason });

export interface AdminRoomRow {
  id: string;
  last_message_at: string | null;
  admin_blocked: number;
  a_hidden_at: string | null;
  b_hidden_at: string | null;
  created_at: string;
  sort_at: string;
  a_id: string;
  a_nickname: string | null;
  a_login_id: string | null;
  b_id: string;
  b_nickname: string | null;
  b_login_id: string | null;
  message_count: number;
  reported: number;
}

export const toAdminRoom = (row: AdminRoomRow): AdminDmRoom => ({
  id: row.id,
  users: [
    toUser({ id: row.a_id, nickname: row.a_nickname, login_id: row.a_login_id }),
    toUser({ id: row.b_id, nickname: row.b_nickname, login_id: row.b_login_id }),
  ],
  messageCount: row.message_count,
  lastMessageAt: row.last_message_at,
  isReported: row.reported === 1,
  isBlocked: row.admin_blocked === 1,
  isDeleted: row.a_hidden_at !== null && row.b_hidden_at !== null,
  createdAt: row.created_at,
});

export function toAdminRoomPage(rows: AdminRoomRow[]): { items: AdminDmRoom[]; nextCursor: string | null } {
  const page = rows.slice(0, ROOM_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map(toAdminRoom),
    nextCursor: rows.length > ROOM_PAGE_SIZE && last ? encodeCursor({ at: last.sort_at, id: last.id }) : null,
  };
}
