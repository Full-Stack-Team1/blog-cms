// 내가 받은 운영자 쪽지(서버 api/admin-notes.ts MyNotes). 따로 쪽지함 없이 메시지 목록 맨 위 "운영자" 대화로 보인다
// (components/chat/operator-notes.tsx). 대화 상자·메시지 탭·떠 있는 버튼의 숫자가 같은 값을 보도록 한 곳에 둔다.
// 서버 모드는 /api/notes, 로컬 로그인 모드는 운영자 화면에서 이 탭에 보낸 쪽지(utils/admin-users.ts)를 "나"(ME)가 받은 것으로 본다.
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/utils/api";
import { ME } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { localNotesFor, readLocalNotes } from "@/utils/admin-users";

export type MyNote = { id: string; title: string; body: string; createdAt: string; readAt: string | null };
export type MyNotes = { items: MyNote[]; unread: number };

let state: MyNotes = { items: [], unread: 0 };
const listeners = new Set<() => void>();
const set = (next: MyNotes) => {
  state = next;
  listeners.forEach((l) => l());
};

export async function loadMyNotes() {
  if (usesLocalAuth()) {
    const items = localNotesFor(ME);
    set({ items, unread: items.filter((n) => !n.readAt).length });
    return;
  }
  const r = await api<MyNotes>("GET", "/api/notes");
  if (r.ok && r.data) set(r.data);
}

/** 운영자 대화를 열면 모두 읽음. */
export async function readMyNotes() {
  if (state.unread === 0) return;
  const now = new Date().toISOString();
  set({ items: state.items.map((n) => (n.readAt ? n : { ...n, readAt: now })), unread: 0 });
  if (usesLocalAuth()) readLocalNotes(ME);
  else await api("POST", "/api/notes/read");
}

/** 받은 쪽지. 처음 쓰일 때와 1분마다 다시 읽는다(새 쪽지가 오면 숫자가 붙는다). */
export function useMyNotes(): MyNotes {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  useEffect(() => {
    void loadMyNotes();
    const timer = setInterval(() => void loadMyNotes(), 60_000);
    return () => clearInterval(timer);
  }, []);
  return value;
}
