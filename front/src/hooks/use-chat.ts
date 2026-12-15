// State of 1:1 대화 (docs/dm-chat-design.md 3장). Everything stays in memory in this tab (공동개발규칙 6: no browser
// storage), on the stand-in data of dummy/chat.ts, until the front is connected to /api/dm (button_action.md 10절).
import { useCallback, useMemo, useState } from "react";
import { usesLocalAuth } from "@/utils/local-auth";
import { useServerChat } from "./use-server-chat";
import { ME } from "@/dummy/blog";
import {
  CHAT_MESSAGES, CHAT_ROOMS, MESSAGE_MAX, POST_PREVIEW, SEND_PER_MINUTE, roomIdWith, unreadIn, type ChatBlock, type ChatMessage, type ChatRoomSeed,
} from "@/dummy/chat";

export type ChatView = "list" | "room" | "new";
/** Why a message did not go (the server answers the same with 403 / 429 / 400). */
export type SendResult = "sent" | "blocked" | "limit" | "empty" | "long";
const MINUTE_MS = 60_000;

/** One row of the conversation list (R8). */
export type ChatRoomSummary = ChatRoomSeed & {
  last: ChatMessage | null;
  /** "나: …", "글을 보냈어요", or "" for a room with no message yet. */
  preview: string;
  unread: number;
  hidden: boolean;
};

const byTime = (a: ChatMessage, b: ChatMessage) => Date.parse(a.at) - Date.parse(b.at);
let made = 0;
const newId = () => `local-${Date.now().toString(36)}-${(made += 1)}`;

function useLocalChat() {
  const [rooms, setRooms] = useState<ChatRoomSeed[]>(CHAT_ROOMS);
  const [messages, setMessages] = useState<ChatMessage[]>(CHAT_MESSAGES);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  /** Desktop: the box is open. Phones use the 메시지 screen instead. */
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<ChatView>("list");
  const [roomId, setRoomId] = useState<string | null>(null);
  /** D2: the post card waiting above the send box until the first message goes. */
  const [pendingPost, setPendingPost] = useState<string | null>(null);
  /** What I was typing, per room, so closing the box does not lose it. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** When my last messages went, for D7 (10 a minute). */
  const [sentAt, setSentAt] = useState<number[]>([]);

  const summaries = useMemo<ChatRoomSummary[]>(() => {
    return rooms
      .map((room) => {
        const list = messages.filter((m) => m.roomId === room.id).sort(byTime);
        const last = list[list.length - 1] ?? null;
        const text = last ? (last.kind === "post" ? POST_PREVIEW : last.body) : "";
        return {
          ...room,
          last,
          preview: last && last.senderId === ME && last.kind === "text" ? `나: ${text}` : text,
          unread: unreadIn(list, room.myReadAt),
          hidden: hidden.has(room.id),
        };
      })
      .filter((r) => r.last !== null && !r.hidden)
      .sort((a, b) => Date.parse(b.last?.at ?? "") - Date.parse(a.last?.at ?? ""));
  }, [rooms, messages, hidden]);

  const unreadTotal = useMemo(() => summaries.reduce((n, r) => n + r.unread, 0), [summaries]);
  const room = rooms.find((r) => r.id === roomId) ?? null;
  const roomMessages = useMemo(() => (roomId ? messages.filter((m) => m.roomId === roomId).sort(byTime) : []), [messages, roomId]);

  /** Opening a room reads everything in it (the server: POST /api/dm/rooms/:id/read). */
  const markRead = useCallback((id: string) => {
    const now = new Date().toISOString();
    setRooms((list) => list.map((r) => (r.id === id ? { ...r, myReadAt: now } : r)));
  }, []);

  /** Finds or makes the room with this person (D1) and shows it in my list again (D8). */
  const openRoomWith = useCallback((userId: string) => {
    const id = roomIdWith(userId);
    setRooms((list) => (list.some((r) => r.id === id) ? list : [...list, { id, userId, myReadAt: null, otherReadAt: null, blocked: null }]));
    setHidden((set) => {
      if (!set.has(id)) return set;
      const next = new Set(set);
      next.delete(id);
      return next;
    });
    setRoomId(id);
    setView("room");
    setOpen(true);
    markRead(id);
    return id;
  }, [markRead]);

  const openRoom = useCallback((id: string) => {
    setRoomId(id);
    setView("room");
    setOpen(true);
    setPendingPost(null);
    markRead(id);
  }, [markRead]);

  /** The paper plane under a post: the room with its author, the post card waiting to go with the first message (R3, D2). */
  const openWithPost = useCallback((post: { id: string; userId: string }) => {
    openRoomWith(post.userId);
    setPendingPost(post.id);
  }, [openRoomWith]);

  const showList = useCallback(() => { setView("list"); setRoomId(null); setPendingPost(null); }, []);
  // ✎ 새 메시지 also opens the chat window, or on wide screens nothing would show (blog-messages page).
  const showNew = useCallback(() => { setView("new"); setRoomId(null); setPendingPost(null); setOpen(true); }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const close = useCallback(() => setOpen(false), []);

  const setDraft = useCallback((id: string, text: string) => setDrafts((d) => ({ ...d, [id]: text })), []);

  /** Sends a text; a waiting post card goes first, 1ms earlier (D2). */
  const send = useCallback((id: string, text: string): SendResult => {
    const target = rooms.find((r) => r.id === id);
    if (!target || target.blocked) return "blocked";
    if (text.trim() === "") return "empty";
    if (text.length > MESSAGE_MAX) return "long";
    const now = Date.now();
    const recent = sentAt.filter((t) => now - t < MINUTE_MS);
    if (recent.length >= SEND_PER_MINUTE) return "limit";
    const out: ChatMessage[] = [];
    if (pendingPost) out.push({ id: newId(), roomId: id, senderId: ME, kind: "post", body: "", postId: pendingPost, at: new Date(now).toISOString() });
    out.push({ id: newId(), roomId: id, senderId: ME, kind: "text", body: text, postId: null, at: new Date(now + out.length).toISOString() });
    setMessages((list) => [...list, ...out]);
    setSentAt([...recent, now]);
    setPendingPost(null);
    setDrafts((d) => ({ ...d, [id]: "" }));
    setHidden((set) => {
      if (!set.has(id)) return set;
      const next = new Set(set);
      next.delete(id);
      return next;
    });
    return "sent";
  }, [rooms, pendingPost, sentAt]);

  /** D8: out of my list only; a new message brings it back. */
  const hide = useCallback((id: string) => {
    setHidden((set) => new Set(set).add(id));
    setView("list");
    setRoomId(null);
  }, []);

  /** 차단하기 / 차단 풀기 (R1). An operator block cannot be lifted here. */
  const setBlocked = useCallback((id: string, on: boolean) => {
    setRooms((list) => list.map((r) => (r.id === id && r.blocked !== "admin" && r.blocked !== "them" ? { ...r, blocked: (on ? "me" : null) as ChatBlock } : r)));
  }, []);

  return useMemo(() => ({
    summaries, unreadTotal, open, view, room, roomId, roomMessages, pendingPost, drafts, error: null as string | null, loadFailed: false, reload: async () => {},
    toggle, close, openRoom, openRoomWith, openWithPost, showList, showNew, send, hide, setBlocked, setDraft, clearError: () => {}, clearPending: () => setPendingPost(null),
  }), [summaries, unreadTotal, open, view, room, roomId, roomMessages, pendingPost, drafts, toggle, close, openRoom, openRoomWith, openWithPost, showList, showNew, send, hide, setBlocked, setDraft]);
}
/** The stand-in conversations in `vite` dev (usesLocalAuth); the server's everywhere else. The choice never changes while the app runs. */
export function useChat(): ChatState {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return usesLocalAuth() ? useLocalChat() : useServerChat();
}
export type ChatState = ReturnType<typeof useLocalChat> | ReturnType<typeof useServerChat>;
