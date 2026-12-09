// 회원 간 1:1 대화(DM) (docs/dm-chat-design.md 4-2·4-3). Types only.

/** The other person of a room, or the sender of a message. avatarUrl stays null until #108 (PATCH /api/blog) gives it. */
export interface DmUser {
  id: string;
  nickname: string | null;
  loginId: string | null;
  avatarUrl: string | null;
}

/** One row of my conversation list (R8). */
export interface DmRoomSummary {
  id: string;
  other: DmUser;
  /** ISO 8601 UTC; null while the room has no message yet. */
  lastMessageAt: string | null;
  /** "글을 보냈어요" for a post card. */
  lastMessagePreview: string;
  /** Messages from the other person after my read line. */
  unreadCount: number;
  /** Who blocked sending in this room, or null when both can send. */
  blockedBy: DmBlockedBy | null;
}

/** me: I blocked the other person · them: the other person blocked me · admin: an operator blocked the room. */
export type DmBlockedBy = "me" | "them" | "admin";

/** The post card of a kind='post' message (R5), read from the post every time (D5). */
export type DmPostCard =
  | {
      unavailable: false;
      postId: string;
      title: string;
      /** The start of the body; the screen clamps it to 3 lines (D4). */
      excerpt: string;
      /** The post's cover photo, or null (then the photo part of the card is left out). */
      coverUrl: string | null;
      author: DmUser;
    }
  | { unavailable: true; postId: string };

export interface DmMessage {
  id: string;
  roomId: string;
  senderId: string;
  kind: "text" | "post";
  /** "" for a post card. */
  body: string;
  /** Only for kind='post'. */
  post: DmPostCard | null;
  /** ISO 8601 UTC. */
  at: string;
}

/** GET /api/dm/rooms?cursor= → data (nextCursor comes with it). */
export interface DmRoomPage {
  items: DmRoomSummary[];
}

/** GET /api/dm/unread → data: the number on the badge (D9 shows 9+ above 9). */
export interface DmUnread {
  total: number;
}

/** POST /api/dm/rooms body: find or make the room with this user (D1). */
export interface OpenDmRoomBody {
  targetUserId: string;
}

/** POST /api/dm/rooms → data: the room id (then GET .../messages gives the room and its messages). */
export interface OpenedDmRoom {
  id: string;
}

/** GET /api/dm/rooms/:id/messages?before=&limit= → data. Messages oldest first; nextCursor is for older ones. */
export interface DmMessagePage {
  room: DmRoomSummary;
  items: DmMessage[];
  /** The other person's read line, for "읽음" under my last message (D11). */
  otherLastReadAt: string | null;
}

/** POST /api/dm/rooms/:id/messages body. A post card always comes with the first text, card first (D2). */
export interface SendDmBody {
  items: SendDmItem[];
}
export type SendDmItem = { kind: "post"; postId: string } | { kind: "text"; body: string };

/** POST /api/dm/rooms/:id/messages → data (201): the saved messages in order. */
export interface SentDm {
  items: DmMessage[];
}

/** POST /api/dm/rooms/:id/read body: raise my read line up to this message time (never lowers it). */
export interface ReadDmBody {
  upTo: string;
}

/** GET /api/dm/users?q= → data: people I can start a conversation with (10 at most). */
export interface DmUserSearch {
  items: DmUser[];
}

/* ---------- 운영자 (role=admin) ---------- */

/** GET /api/admin/dm/rooms?tab=all|flagged&q=&cursor= → data. */
export interface AdminDmRoomPage {
  items: AdminDmRoom[];
}
export interface AdminDmRoom {
  id: string;
  users: [DmUser, DmUser];
  messageCount: number;
  lastMessageAt: string | null;
  /** A report not handled yet. */
  isReported: boolean;
  isBlocked: boolean;
  /** Both people removed the room from their list. */
  isDeleted: boolean;
  createdAt: string;
}

/** GET /api/admin/dm/rooms/:id/messages?before= → data (read only; the people's read lines do not move). */
export interface AdminDmMessagePage {
  room: AdminDmRoom;
  items: DmMessage[];
}

/** POST /api/admin/dm/rooms/:id/block body. reason 2–500자. */
export interface AdminDmBlockBody {
  blocked: boolean;
  reason: string;
}

/** DELETE /api/admin/dm/rooms/:id body. reason 2–500자. */
export interface AdminDmDeleteBody {
  reason: string;
}

/* ---------- 실시간 (WebSocket GET /api/dm/socket) ---------- */

/** Server → browser. */
export type DmSocketEvent =
  | { type: "dm:message:created"; roomId: string; message: DmMessage }
  | { type: "dm:unread:updated"; total: number; roomId: string; roomUnread: number }
  | { type: "dm:message:read"; roomId: string; readerId: string; upTo: string }
  | { type: "dm:typing:started"; roomId: string; userId: string }
  | { type: "dm:typing:stopped"; roomId: string; userId: string }
  | { type: "dm:room:updated"; roomId: string };

/** Browser → server. A ping is answered with { type: "pong" } without waking the server. */
export type DmSocketCommand = { type: "typing"; roomId: string; on: boolean } | { type: "ping" };
