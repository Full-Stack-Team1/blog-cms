// 1:1 대화 on the server (/api/dm, types in /api/dm.ts; button_action.md 10절). Same state shape as the stand-in useLocalChat
// so the chat screens do not change: rooms and messages come from GET /api/dm/rooms and .../messages, new messages and read
// lines arrive on the WebSocket (GET /api/dm/socket), and every write goes to the server first.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ME } from "@/dummy/blog";
import { MESSAGE_MAX, POST_PREVIEW, SEND_PER_MINUTE, unreadIn, type ChatBlock, type ChatMessage, type ChatRoomSeed } from "@/dummy/chat";
import { api, type ApiResult } from "@/utils/api";
import { knowUser, putPost, screenUser, serverUser, signedIn, toPost, touch } from "@/utils/server-data";
import type { ChatRoomSummary, ChatView, SendResult } from "./use-chat";

type DmUser = { id: string; nickname: string | null; loginId: string | null; avatarUrl: string | null };
type DmPostCard =
  | { unavailable: false; postId: string; title: string; excerpt: string; coverUrl: string | null; author: DmUser }
  | { unavailable: true; postId: string };
type DmMessage = { id: string; roomId: string; senderId: string; kind: "text" | "post"; body: string; post: DmPostCard | null; at: string };
type DmRoom = { id: string; other: DmUser; lastMessageAt: string | null; unreadCount: number; blockedBy: ChatBlock };
type DmPage = { room: DmRoom; items: DmMessage[]; otherLastReadAt: string | null };
type SocketEvent =
  | { type: "dm:message:created"; roomId: string; message: DmMessage }
  | { type: "dm:message:read"; roomId: string; readerId: string; upTo: string }
  | { type: "dm:room:updated"; roomId: string }
  | { type: "dm:unread:updated"; roomId: string; total: number; roomUnread: number }
  | { type: string; roomId?: string };

const MINUTE_MS = 60_000;
const RECONNECT_MS = 3000;
/** At most this many pages of rooms (20 each) are read on start. */
const ROOM_PAGES = 10;
const byTime = (a: ChatMessage, b: ChatMessage) => Date.parse(a.at) - Date.parse(b.at);
const nameOf = (u: DmUser) => u.nickname ?? u.loginId;

/** A server message in the screens' shape; a post card's post is put in POSTS so the card can draw it. */
function toMessage(m: DmMessage): ChatMessage {
  if (m.post && !m.post.unavailable) {
    const p = m.post;
    knowUser(p.author.id, nameOf(p.author));
    const post = toPost(p.postId, screenUser(p.author.id), p.title, [p.excerpt], "public", m.at);
    if (p.coverUrl) post.photos = [p.coverUrl];
    putPost(post);
  }
  return { id: m.id, roomId: m.roomId, senderId: screenUser(m.senderId), kind: m.kind, body: m.body, postId: m.post?.postId ?? null, at: m.at };
}

/** My read line from the server's unread count: the other person's messages after it are the unread ones. */
function readLine(list: ChatMessage[], unread: number): string | null {
  const theirs = list.filter((m) => m.senderId !== ME).sort(byTime);
  if (unread <= 0) return list.length ? list[list.length - 1].at : null;
  return theirs[theirs.length - unread - 1]?.at ?? null;
}

export function useServerChat() {
  const [rooms, setRooms] = useState<ChatRoomSeed[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<ChatView>("list");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [pendingPost, setPendingPost] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sentAt, setSentAt] = useState<number[]>([]);
  /** The server's sentence when a write failed; the room shows it once. */
  const [error, setError] = useState<string | null>(null);
  const showing = useRef<string | null>(null);
  showing.current = open && view === "room" ? roomId : null;

  const addMessages = useCallback((list: ChatMessage[]) => {
    setMessages((old) => {
      const known = new Set(old.map((m) => m.id));
      const fresh = list.filter((m) => !known.has(m.id));
      return fresh.length ? [...old, ...fresh] : old;
    });
  }, []);

  // [나가기]한 방 (유저 시나리오 C17): 나간 뒤 서버가 보내는 dm:room:updated로 loadRoom이 방을 다시 넣어
  // 새로고침 전까지 목록에 남았다. 새 메시지가 오거나 내가 다시 대화를 열 때만 다시 넣는다.
  const leftRooms = useRef(new Set<string>());

  /** One room and its latest messages (GET /api/dm/rooms/:id/messages). */
  const loadRoom = useCallback(async (id: string): Promise<boolean> => {
    if (leftRooms.current.has(id)) return true;
    const r = await api<DmPage>("GET", `/api/dm/rooms/${encodeURIComponent(id)}/messages`);
    if (!r.ok) return false;
    if (leftRooms.current.has(id)) return true;
    const { room, items, otherLastReadAt } = r.data;
    knowUser(room.other.id, nameOf(room.other));
    const list = items.map(toMessage);
    const seed: ChatRoomSeed = { id: room.id, userId: room.other.id, myReadAt: readLine(list, room.unreadCount), otherReadAt: otherLastReadAt, blocked: room.blockedBy };
    setRooms((old) => [...old.filter((x) => x.id !== room.id), seed]);
    setMessages((old) => [...old.filter((m) => m.roomId !== room.id), ...list]);
    touch();
    return true;
  }, []);

  /** My whole list (GET /api/dm/rooms), each room with its messages. */
  // The badge's number from the server (GET /api/dm/unread, then dm:unread:updated); null until it answers.
  const [serverUnread, setServerUnread] = useState<number | null>(null);
  // 대화 목록을 못 읽었으면 (유저 시나리오 C12: 429 등) "대화 없음" 대신 오류와 [다시 시도]를 보인다.
  const [loadFailed, setLoadFailed] = useState(false);
  const loadAll = useCallback(async () => {
    void api<{ total: number }>("GET", "/api/dm/unread").then((u) => { if (u.ok) setServerUnread(u.data.total); });
    // Rooms come a page at a time (nextCursor); read on so older conversations are in the list too.
    const items: DmRoom[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < ROOM_PAGES; page += 1) {
      const r: ApiResult<{ items: DmRoom[] } | DmRoom[]> = await api("GET", `/api/dm/rooms${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      if (!r.ok) { setLoadFailed(true); return; }
      setLoadFailed(false);
      items.push(...(Array.isArray(r.data) ? r.data : r.data.items));
      cursor = r.nextCursor;
      if (!cursor) break;
    }
    await Promise.all(items.map((room) => loadRoom(room.id)));
  }, [loadRoom]);

  const markRead = useCallback((id: string, upTo?: string) => {
    setMessages((list) => {
      const last = upTo ?? list.filter((m) => m.roomId === id).sort(byTime).at(-1)?.at;
      if (last) {
        setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, myReadAt: last } : r)));
        // The socket also sends the new count; reading it here keeps the badge right when the socket is down.
        void api("POST", `/api/dm/rooms/${encodeURIComponent(id)}/read`, { upTo: last })
          .then(() => api<{ total: number }>("GET", "/api/dm/unread"))
          .then((u) => { if (u.ok) setServerUnread(u.data.total); });
      }
      return list;
    });
  }, []);

  // The list on start, then the socket for what comes later (reconnects after a drop).
  useEffect(() => {
    if (!signedIn()) return;
    void loadAll();
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    const connect = () => {
      socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/dm/socket`);
      socket.onmessage = (e) => {
        const ev = JSON.parse(String(e.data)) as SocketEvent;
        if (ev.type === "dm:message:created" && "message" in ev) {
          const m = toMessage(ev.message);
          leftRooms.current.delete(ev.roomId);
          setRooms((rs) => {
            if (!rs.some((r) => r.id === ev.roomId)) void loadRoom(ev.roomId);
            return rs;
          });
          addMessages([m]);
          if (showing.current === ev.roomId && m.senderId !== ME) markRead(ev.roomId, m.at);
        } else if (ev.type === "dm:message:read" && "readerId" in ev && screenUser(ev.readerId) !== ME) {
          setRooms((rs) => rs.map((r) => (r.id === ev.roomId ? { ...r, otherReadAt: ev.upTo } : r)));
        } else if (ev.type === "dm:unread:updated" && "total" in ev) {
          setServerUnread(ev.total);
        } else if (ev.type === "dm:room:updated" && ev.roomId) {
          void loadRoom(ev.roomId);
        }
      };
      socket.onclose = () => { if (live) timer = setTimeout(connect, RECONNECT_MS); };
    };
    connect();
    return () => { live = false; clearTimeout(timer); socket?.close(); };
  }, [loadAll, loadRoom, addMessages, markRead]);

  const summaries = useMemo<ChatRoomSummary[]>(() => {
    return rooms
      .map((room) => {
        const list = messages.filter((m) => m.roomId === room.id).sort(byTime);
        const last = list[list.length - 1] ?? null;
        const text = last ? (last.kind === "post" ? POST_PREVIEW : last.body) : "";
        return {
          ...room, last,
          preview: last && last.senderId === ME && last.kind === "text" ? `나: ${text}` : text,
          unread: unreadIn(list, room.myReadAt),
          hidden: false,
        };
      })
      .filter((r) => r.last !== null)
      .sort((a, b) => Date.parse(b.last?.at ?? "") - Date.parse(a.last?.at ?? ""));
  }, [rooms, messages]);

  // The server's count covers every room; the sum of the loaded rooms is only the stand-in until it answers.
  const unreadTotal = useMemo(() => serverUnread ?? summaries.reduce((n, r) => n + r.unread, 0), [serverUnread, summaries]);
  const room = rooms.find((r) => r.id === roomId) ?? null;
  const roomMessages = useMemo(() => (roomId ? messages.filter((m) => m.roomId === roomId).sort(byTime) : []), [messages, roomId]);

  const openRoom = useCallback((id: string) => {
    setRoomId(id); setView("room"); setOpen(true); setPendingPost(null);
    markRead(id);
  }, [markRead]);

  /** Finds or makes the room with this person (POST /api/dm/rooms, D1). */
  const openRoomWith = useCallback(async (userId: string) => {
    const r = await api<{ id: string }>("POST", "/api/dm/rooms", { targetUserId: serverUser(userId) });
    if (!r.ok) { setError(r.error ?? "대화방을 열지 못했어요."); return null; }
    leftRooms.current.delete(r.data.id);
    await loadRoom(r.data.id);
    setRoomId(r.data.id); setView("room"); setOpen(true);
    markRead(r.data.id);
    return r.data.id;
  }, [loadRoom, markRead]);

  const openWithPost = useCallback((post: { id: string; userId: string }) => {
    void openRoomWith(post.userId).then((id) => { if (id) setPendingPost(post.id); });
  }, [openRoomWith]);

  const showList = useCallback(() => { setView("list"); setRoomId(null); setPendingPost(null); }, []);
  // ✎ 새 메시지 also opens the chat window, or on wide screens nothing would show (blog-messages page).
  const showNew = useCallback(() => { setView("new"); setRoomId(null); setPendingPost(null); setOpen(true); }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const close = useCallback(() => setOpen(false), []);
  const setDraft = useCallback((id: string, text: string) => setDrafts((d) => ({ ...d, [id]: text })), []);

  /** POST /api/dm/rooms/:id/messages; a waiting post card goes first (D2). On failure the text comes back to the box. */
  const send = useCallback((id: string, text: string): SendResult => {
    const target = rooms.find((r) => r.id === id);
    if (!target || target.blocked) return "blocked";
    if (text.trim() === "") return "empty";
    if (text.length > MESSAGE_MAX) return "long";
    const now = Date.now();
    const recent = sentAt.filter((t) => now - t < MINUTE_MS);
    if (recent.length >= SEND_PER_MINUTE) return "limit";
    const items = [...(pendingPost ? [{ kind: "post", postId: pendingPost }] : []), { kind: "text", body: text }];
    setSentAt([...recent, now]);
    setPendingPost(null);
    setDrafts((d) => ({ ...d, [id]: "" }));
    void api<{ items: DmMessage[] }>("POST", `/api/dm/rooms/${encodeURIComponent(id)}/messages`, { items }).then((r) => {
      if (r.ok) { addMessages(r.data.items.map(toMessage)); touch(); return; }
      setDrafts((d) => ({ ...d, [id]: text }));
      setError(r.error ?? "메시지를 보내지 못했어요.");
    });
    return "sent";
  }, [rooms, pendingPost, sentAt, addMessages]);

  /** D8: out of my list only (POST .../hide); a new message brings it back. */
  const hide = useCallback((id: string) => {
    leftRooms.current.add(id);
    void api("POST", `/api/dm/rooms/${encodeURIComponent(id)}/hide`);
    setRooms((rs) => rs.filter((r) => r.id !== id));
    setMessages((ms) => ms.filter((m) => m.roomId !== id));
    setView("list"); setRoomId(null);
  }, []);

  /** 차단하기 / 차단 풀기 (PUT / DELETE /api/users/:id/block). */
  const setBlocked = useCallback((id: string, on: boolean) => {
    const target = rooms.find((r) => r.id === id);
    if (!target || target.blocked === "admin" || target.blocked === "them") return;
    void api(on ? "PUT" : "DELETE", `/api/users/${encodeURIComponent(serverUser(target.userId))}/block`).then((r) => {
      if (!r.ok) setError(r.error ?? "차단을 바꾸지 못했어요.");
    });
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, blocked: (on ? "me" : null) as ChatBlock } : r)));
  }, [rooms]);

  const clearError = useCallback(() => setError(null), []);

  return useMemo(() => ({
    summaries, unreadTotal, open, view, room, roomId, roomMessages, pendingPost, drafts, error, loadFailed, reload: loadAll,
    toggle, close, openRoom, openRoomWith, openWithPost, showList, showNew, send, hide, setBlocked, setDraft, clearError, clearPending: () => setPendingPost(null),
  }), [summaries, unreadTotal, open, view, room, roomId, roomMessages, pendingPost, drafts, error, loadFailed, loadAll, toggle, close, openRoom, openRoomWith, openWithPost, showList, showNew, send, hide, setBlocked, setDraft, clearError]);
}

/** GET /api/dm/users?q=: people I can write to. They are put in USERS so the list can draw them. */
export async function searchDmUsers(q: string): Promise<string[]> {
  const r = await api<{ items: DmUser[] } | DmUser[]>("GET", `/api/dm/users?q=${encodeURIComponent(q)}`);
  if (!r.ok) return [];
  const items = Array.isArray(r.data) ? r.data : r.data.items;
  items.forEach((u) => knowUser(u.id, nameOf(u)));
  return items.map((u) => u.id);
}
