// Stand-in 1:1 conversations (docs/dm-chat-design.md) until the front is connected to the server (/api/dm, /api/dm.ts).
// Same shapes as the server's: one room per pair (D1), a read line per person instead of a read mark per message.
import { ME } from "./blog";

export type ChatMessage = {
  id: string;
  roomId: string;
  senderId: string;
  /** text: a message · post: a post card (R5), always followed by the first text (D2). */
  kind: "text" | "post";
  /** "" for a post card. */
  body: string;
  /** Only for kind "post": the post shown on the card. */
  postId: string | null;
  at: string;
};

/** me: I blocked the other person · them: they blocked me · admin: an operator blocked the room (4-4). */
export type ChatBlock = "me" | "them" | "admin" | null;

export type ChatRoomSeed = {
  id: string;
  /** The other person (a key of USERS). */
  userId: string;
  /** My read line: messages after this from the other person are unread. */
  myReadAt: string | null;
  /** The other person's read line, for "읽음" under my last message (D11). */
  otherReadAt: string | null;
  blocked: ChatBlock;
};

const M = (id: string, roomId: string, senderId: string, body: string, at: string, postId: string | null = null): ChatMessage =>
  ({ id, roomId, senderId, kind: postId ? "post" : "text", body: postId ? "" : body, postId, at });

export const CHAT_ROOMS: ChatRoomSeed[] = [
  { id: "me:seoyeon", userId: "seoyeon", myReadAt: "2026-12-08T09:20:00+09:00", otherReadAt: "2026-12-08T09:21:00+09:00", blocked: null },
  { id: "hana:me", userId: "hana", myReadAt: "2026-12-07T22:10:00+09:00", otherReadAt: null, blocked: null },
  { id: "me:minjun", userId: "minjun", myReadAt: "2026-12-06T17:00:00+09:00", otherReadAt: "2026-12-06T17:59:00+09:00", blocked: null },
  { id: "jiho:me", userId: "jiho", myReadAt: "2026-12-03T13:25:00+09:00", otherReadAt: "2026-12-03T13:30:00+09:00", blocked: null },
];

export const CHAT_MESSAGES: ChatMessage[] = [
  M("d1", "me:seoyeon", ME, "", "2026-12-08T09:18:00+09:00", "s1"),
  M("d2", "me:seoyeon", ME, "이 비빔밥 오늘 저녁에 해 보려고요! 고추장은 어떤 거 쓰셨어요?", "2026-12-08T09:18:00.001+09:00"),
  M("d3", "me:seoyeon", "seoyeon", "마트에서 파는 기본 고추장이에요 ㅎㅎ", "2026-12-08T09:20:00+09:00"),
  M("d4", "me:seoyeon", ME, "감사해요!", "2026-12-08T09:21:00+09:00"),
  M("d5", "me:seoyeon", "seoyeon", "레시피 그대로 해 보셨어요?", "2026-12-08T09:39:00+09:00"),
  M("d6", "me:seoyeon", "seoyeon", "레시피 그대로 해봤는데 맛있었어요!", "2026-12-08T09:40:00+09:00"),
  M("d7", "hana:me", ME, "", "2026-12-07T22:10:00+09:00", "h1"),
  M("d8", "hana:me", ME, "여기 이번 주말에 가 보려고요. 주차할 곳 있나요?", "2026-12-07T22:10:00.001+09:00"),
  M("d9", "me:minjun", "minjun", "블로그 글쓰기 화면 코드 봤어요. 잘 만드셨네요", "2026-12-06T16:50:00+09:00"),
  M("d10", "me:minjun", ME, "감사합니다 ㅎㅎ 아직 고칠 게 많아요", "2026-12-06T16:58:00+09:00"),
  M("d11", "me:minjun", "minjun", "내일 코드 같이 봐요", "2026-12-06T18:03:00+09:00"),
  M("d12", "jiho:me", "jiho", "노을 사진 보고 연락드려요", "2026-12-03T13:20:00+09:00"),
  M("d13", "jiho:me", ME, "사진 너무 좋네요", "2026-12-03T13:25:00+09:00"),
];

/** Messages from the other person after my read line. */
export const unreadIn = (messages: ChatMessage[], myReadAt: string | null) =>
  messages.filter((m) => m.senderId !== ME && (myReadAt === null || Date.parse(m.at) > Date.parse(myReadAt))).length;

/** Unread messages across all stand-in rooms (the onboarding demo's tab badge). */
export const dmUnreadTotal = (rooms = CHAT_ROOMS, messages = CHAT_MESSAGES) =>
  rooms.reduce((sum, r) => sum + unreadIn(messages.filter((m) => m.roomId === r.id), r.myReadAt), 0);

/** The badge text: past 9 it shows "9+" so it stays inside the round badge (D9). */
export const BADGE_CAP = 9;
export const badgeText = (n: number) => (n > BADGE_CAP ? `${BADGE_CAP}+` : String(n));
/** D7: one message is at most 1000 characters. */
export const MESSAGE_MAX = 1000;
/** D7: at most 10 messages a minute. */
export const SEND_PER_MINUTE = 10;
/** The list says this for a post card, like the server's preview. */
export const POST_PREVIEW = "글을 보냈어요";
/** One room per pair, named from the two ids like the server ("작은 id:큰 id"). */
export const roomIdWith = (userId: string) => (ME < userId ? `${ME}:${userId}` : `${userId}:${ME}`);
