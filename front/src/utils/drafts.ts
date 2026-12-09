// 임시저장 (button_action.md 1-2, 1-4): the editor's [저장], the count beside it and the 임시저장 글 list, on the server's
// /api/posts/drafts. The draft being written is remembered here, so the next 저장 overwrites it and 발행 publishes it.
import { useSyncExternalStore } from "react";
import { api } from "./api";

type Doc = { type: string; text?: string; attrs?: { src?: string }; content?: Doc[] };
export type DraftItem = { id: string; title: string; savedAt: string };

let count = 0;
let list: DraftItem[] = [];
/** The draft in the editor now (its id and the revision the next save sends as If-Match). */
let current: { id: string; revision: number } | null = null;
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version += 1; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** The count and list, re-read on every change. */
export function useDrafts(): { count: number; list: DraftItem[] } {
  useSyncExternalStore(subscribe, () => version);
  return { count, list };
}

export const currentDraft = () => current;
/** A new, empty editor: the next 저장 makes a new draft. */
export function forgetDraft() { current = null; }

/** GET /api/posts/drafts/count and the newest page of GET /api/posts/drafts. */
export async function loadDrafts(): Promise<void> {
  const [c, l] = await Promise.all([
    api<{ count: number }>("GET", "/api/posts/drafts/count"),
    api<DraftItem[]>("GET", "/api/posts/drafts?sort=latest"),
  ]);
  if (c.ok) count = c.data.count;
  if (l.ok) list = l.data;
  changed();
}

/** [저장]: the first save makes the draft (POST), later ones overwrite it (PUT, If-Match). Returns the server's sentence on failure. */
export async function saveDraft(title: string, doc: Doc): Promise<string | null> {
  const r = current
    ? await api<{ id: string }>("PUT", `/api/posts/drafts/${current.id}`, { title, doc }, { "If-Match": String(current.revision) })
    : await api<{ id: string }>("POST", "/api/posts/drafts", { title, doc });
  if (!r.ok) return r.error ?? "저장하지 못했어요.";
  current = { id: r.data.id, revision: r.revision ?? 1 };
  await loadDrafts();
  return null;
}

/** 임시저장 글 → 불러오기 (GET /api/posts/drafts/:id). */
export async function openDraft(id: string): Promise<{ title: string; doc: Doc } | null> {
  const r = await api<{ title: string; doc: Doc }>("GET", `/api/posts/drafts/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  current = { id, revision: r.revision ?? 1 };
  return r.data;
}

/** 편집 → 삭제 (DELETE /api/posts/drafts/:id, permanent). */
export async function deleteDraft(id: string): Promise<string | null> {
  const r = await api("DELETE", `/api/posts/drafts/${encodeURIComponent(id)}`);
  if (!r.ok) return r.error ?? "지우지 못했어요.";
  if (current?.id === id) current = null;
  await loadDrafts();
  return null;
}

/** After 발행 the draft is a post: drop it from the editor and re-count. */
export async function draftPublished(): Promise<void> {
  current = null;
  await loadDrafts();
}
