// 임시저장 (button_action.md 1-2, 1-4): the editor's [저장], the count beside it and the 임시저장 글 list, on the server's
// /api/posts/drafts. The draft being written is remembered here, so the next 저장 overwrites it and 발행 publishes it.
import { useSyncExternalStore } from "react";
import { api } from "./api";

type Doc = { type: string; text?: string; attrs?: { src?: string }; content?: Doc[] };
/** publishAt: when the draft is scheduled (예약 발행, #428), else null. */
export type DraftItem = { id: string; title: string; savedAt: string; publishAt?: string | null };

let count = 0;
let list: DraftItem[] = [];
/** The draft in the editor now (its id, the revision the next save sends as If-Match, and its schedule). */
let current: { id: string; revision: number; publishAt?: string | null } | null = null;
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
/**
 * 글 종류 of a new draft (8-13, #317): 관리 opens the editor with ?type=page|template|notice. The server sets the kind once,
 * on the first save (POST /api/posts/drafts { kind }); 공지 is a post with isNotice (민성 님 유저 시나리오 A 공지·페이지·서식).
 */
export type NewKind = "post" | "page" | "template";
let newKind: NewKind = "post";
export function setNewKind(kind: NewKind) { newKind = kind; }
export const kindBody = () => (newKind === "post" ? {} : { kind: newKind });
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
    : await api<{ id: string }>("POST", "/api/posts/drafts", { title, doc, ...kindBody() });
  if (!r.ok) return r.error ?? "저장하지 못했어요.";
  current = { id: r.data.id, revision: r.revision ?? 1 };
  await loadDrafts();
  return null;
}

/** 임시저장 글 → 불러오기 (GET /api/posts/drafts/:id). */
export async function openDraft(id: string): Promise<{ title: string; doc: Doc } | null> {
  const r = await api<{ title: string; doc: Doc; publishAt?: string | null }>("GET", `/api/posts/drafts/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  current = { id, revision: r.revision ?? 1, publishAt: r.data.publishAt ?? null };
  return r.data;
}

/** After [예약 발행]: the editor keeps the scheduled draft (its new revision), so 저장 overwrites it and 발행 changes or ends the schedule. */
export async function draftScheduled(id: string, revision: number, publishAt: string): Promise<void> {
  current = { id, revision, publishAt };
  await loadDrafts();
}

/**
 * 임시저장 글 → [예약 취소] (#428): reads the draft's revision, then DELETE /api/posts/:id/schedule with it as If-Match.
 * The draft stays, unscheduled. null when done, else the server's sentence (404 when it was published or canceled meanwhile).
 */
export async function cancelSchedule(id: string): Promise<string | null> {
  const d = await api("GET", `/api/posts/drafts/${encodeURIComponent(id)}`);
  if (!d.ok) { await loadDrafts(); return d.error ?? "예약된 글을 찾을 수 없어요."; }
  const revision = d.revision ?? 1;
  const r = await api("DELETE", `/api/posts/${encodeURIComponent(id)}/schedule`, undefined, { "If-Match": String(revision) });
  if (r.ok && current?.id === id) current = { id, revision: r.revision ?? revision + 1, publishAt: null };
  await loadDrafts();
  return r.ok ? null : r.error ?? "예약을 취소하지 못했어요.";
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

/** 서식 불러오기 (A18): 내 서식 목록(GET /api/manage/templates, 최근 저장 순 첫 쪽). */
export async function loadTemplates(): Promise<DraftItem[] | { error: string }> {
  const r = await api<{ items: DraftItem[] }>("GET", "/api/manage/templates?page=1");
  return r.ok && r.data ? r.data.items : { error: r.error ?? "서식 목록을 불러오지 못했어요." };
}

/**
 * 서식 하나의 제목·본문. openDraft와 달리 지금 쓰는 글(current)로 삼지 않는다: 불러온 내용은 새 글로 복사되고,
 * 서식 자체는 그대로 남는다.
 */
export async function readTemplate(id: string): Promise<{ title: string; doc: Doc } | null> {
  const r = await api<{ title: string; doc: Doc }>("GET", `/api/posts/drafts/${encodeURIComponent(id)}`);
  return r.ok && r.data ? r.data : null;
}
