// 신고된 대화 보기 (서버 api/dm.ts 운영자 부분, /api/admin/dm): 신고 상세에서 그 대화방을 읽기 전용으로 열고, 막은 방을 푼다.
// 운영자가 신고 없이 모든 대화방을 훑는 화면은 두지 않는다(개인 메시지). 막기는 신고 처리의 "조치"가 한다.
// 로컬 로그인 모드(vite dev, 서버 없음)는 더미 대화(dummy/chat.ts)에 다른 회원끼리의 방 두 개를 더해 쓰고, 막기·풀기는 이 탭이
// 열려 있는 동안만 기억한다.
import { api } from "@/utils/api";
import { ME, USERS } from "@/dummy/blog";
import { CHAT_MESSAGES, CHAT_ROOMS } from "@/dummy/chat";
import { usesLocalAuth } from "@/utils/local-auth";

/** api/dm.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type AdminDmUser = { id: string; nickname: string | null; loginId: string | null; avatarUrl: string | null };
export type AdminDmRoom = {
  id: string;
  users: [AdminDmUser, AdminDmUser];
  messageCount: number;
  lastMessageAt: string | null;
  isReported: boolean;
  isBlocked: boolean;
  /** 두 사람 모두 목록에서 지운 방. */
  isDeleted: boolean;
  createdAt: string;
};
export type AdminDmMessage = {
  id: string;
  roomId: string;
  senderId: string;
  kind: "text" | "post";
  body: string;
  post: { unavailable: false; postId: string; title: string } | { unavailable: true; postId: string } | null;
  at: string;
};
export type Loaded<T> = { ok: true; data: T; nextCursor?: string | null } | { ok: false; error: string };

export const DM_REASON_MIN = 2;
export const DM_REASON_MAX = 500;

// ---- 로컬 로그인 모드 ----
type LocalMessage = { id: string; roomId: string; senderId: string; body: string; postId: string | null; at: string };
const EXTRA_MESSAGES: LocalMessage[] = [
  { id: "x1", roomId: "hana:jiho", senderId: "jiho", body: "사진 보정 강의 들어 보실래요? 링크 보내 드릴게요 bit.ly/xxxx", postId: null, at: "2026-12-09T20:01:00+09:00" },
  { id: "x2", roomId: "hana:jiho", senderId: "hana", body: "괜찮아요.", postId: null, at: "2026-12-09T20:05:00+09:00" },
  { id: "x3", roomId: "hana:jiho", senderId: "jiho", body: "지금 신청하면 반값이에요! 오늘까지만", postId: null, at: "2026-12-09T20:06:00+09:00" },
  { id: "x4", roomId: "minjun:seoyeon", senderId: "seoyeon", body: "API 글 잘 봤어요. 질문 하나 드려도 될까요?", postId: null, at: "2026-12-10T11:00:00+09:00" },
  { id: "x5", roomId: "minjun:seoyeon", senderId: "minjun", body: "네 편하게 물어보세요!", postId: null, at: "2026-12-10T11:04:00+09:00" },
];
const localMessages = (): LocalMessage[] => [
  ...CHAT_MESSAGES.map((m) => ({ id: m.id, roomId: m.roomId, senderId: m.senderId, body: m.body, postId: m.postId, at: m.at })),
  ...EXTRA_MESSAGES,
];
const localRoomIds = (): string[] => [...CHAT_ROOMS.map((r) => r.id), "hana:jiho", "minjun:seoyeon"];

const localBlocked = new Set<string>(["hana:jiho"]);
/** 처리 전 신고가 걸린 방(신고 더미가 알려 준다). */
let reportedRooms: () => Set<string> = () => new Set();
export const setLocalReportedRooms = (fn: () => Set<string>) => {
  reportedRooms = fn;
};
export const localRoomExists = (roomId: string) => localRoomIds().includes(roomId);
export const blockLocalRoom = (roomId: string) => localBlocked.add(roomId);
export const isLocalRoomBlocked = (roomId: string) => localBlocked.has(roomId);
export const localMessage = (id: string) => localMessages().find((m) => m.id === id);
/** "a:b" 방의 두 사람. */
export const localRoomUsers = (roomId: string): [string, string] => roomId.split(":") as [string, string];

const dmUser = (id: string): AdminDmUser => ({ id, nickname: USERS[id]?.name ?? null, loginId: id === ME ? "me" : id, avatarUrl: null });

function localRoom(id: string): AdminDmRoom {
  const msgs = localMessages().filter((m) => m.roomId === id);
  const [a, b] = localRoomUsers(id);
  const last = msgs.reduce<string | null>((at, m) => (at === null || m.at > at ? m.at : at), null);
  return {
    id,
    users: [dmUser(a), dmUser(b)],
    messageCount: msgs.length,
    lastMessageAt: last,
    isReported: reportedRooms().has(id),
    isBlocked: localBlocked.has(id),
    isDeleted: false,
    createdAt: msgs[0]?.at ?? "2026-12-01T00:00:00+09:00",
  };
}

export const dmUserName = (u: AdminDmUser) => u.nickname ?? u.loginId ?? "알 수 없는 회원";

/** 대화 열람(읽기 전용, 서버는 열람 기록을 남긴다). 오래된 것부터 보여 주도록 시간순으로 돌려준다. */
export async function loadAdminRoomMessages(roomId: string): Promise<Loaded<{ room: AdminDmRoom; items: AdminDmMessage[] }>> {
  if (usesLocalAuth()) {
    if (!localRoomExists(roomId)) return { ok: false, error: "대화방을 찾을 수 없어요." };
    const items = localMessages()
      .filter((m) => m.roomId === roomId)
      .sort((x, y) => x.at.localeCompare(y.at))
      .map<AdminDmMessage>((m) => ({
        id: m.id,
        roomId: m.roomId,
        senderId: m.senderId,
        kind: m.postId ? "post" : "text",
        body: m.body,
        post: m.postId ? { unavailable: false, postId: m.postId, title: m.postId } : null,
        at: m.at,
      }));
    return { ok: true, data: { room: localRoom(roomId), items } };
  }
  const r = await api<{ room: AdminDmRoom; items: AdminDmMessage[] }>("GET", `/api/admin/dm/rooms/${encodeURIComponent(roomId)}/messages?limit=50`);
  if (!r.ok || !r.data) return { ok: false, error: r.error ?? "대화를 불러오지 못했어요." };
  return { ok: true, data: { room: r.data.room, items: [...r.data.items].sort((x, y) => x.at.localeCompare(y.at)) } };
}

/** 운영자 차단 / 차단 해제. 사유는 감사 로그에 남는다. */
export async function setRoomBlocked(roomId: string, blocked: boolean, reason: string): Promise<Loaded<null>> {
  if (usesLocalAuth()) {
    if (blocked) localBlocked.add(roomId);
    else localBlocked.delete(roomId);
    return { ok: true, data: null };
  }
  const r = await api("POST", `/api/admin/dm/rooms/${encodeURIComponent(roomId)}/block`, { blocked, reason });
  return r.ok ? { ok: true, data: null } : { ok: false, error: r.error ?? "차단 상태를 바꾸지 못했어요." };
}
