// 운영자 댓글 관리·금칙어 (#436, button_action.md 10-10·10-11, 서버 api/admin-moderation.ts).
// 로컬 로그인 모드(vite dev, 서버 없음)는 더미 댓글 몇 개로 같은 화면을 쓰고, 바꾼 것은 이 탭에서만 기억한다.
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";

export type AdminCommentKind = "comment" | "guestbook";
export type AdminCommentState = "live" | "deleted";
/** 서버 api/admin-moderation.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type AdminCommentItem = {
  id: string; kind: AdminCommentKind; text: string; createdAt: string; authorId: string; authorName: string | null;
  targetId: string; targetName: string | null; deletedAt: string | null; deletedByName: string | null;
};
export type AdminCommentPage = { items: AdminCommentItem[]; total: number; page: number; pageSize: number };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export const BANNED_MAX = 200;
export const BANNED_WORD_MAX = 30;

const failed = (r: { error: string | null; fields: { message: string }[] }, fallback: string) =>
  ({ ok: false as const, error: r.fields[0]?.message ?? r.error ?? fallback });

// ---- 로컬 로그인 모드 ----
const LOCAL: AdminCommentItem[] = [
  { id: "c1", kind: "comment", text: "좋은 글 잘 읽었어요!", createdAt: "2026-12-11T03:00:00.000Z", authorId: "u1", authorName: "산책자", targetId: "p1", targetName: "겨울 산책 코스", deletedAt: null, deletedByName: null },
  { id: "c2", kind: "comment", text: "무료 광고 클릭하세요", createdAt: "2026-12-11T02:00:00.000Z", authorId: "u2", authorName: "홍보봇", targetId: "p1", targetName: "겨울 산책 코스", deletedAt: null, deletedByName: null },
  { id: "g1", kind: "guestbook", text: "놀러 왔어요 :)", createdAt: "2026-12-10T05:00:00.000Z", authorId: "u1", authorName: "산책자", targetId: "me", targetName: "나", deletedAt: null, deletedByName: null },
];
let localWords: string[] = ["광고"];

export async function loadAdminComments(kind: AdminCommentKind, state: AdminCommentState, q: string, page: number): Promise<Loaded<AdminCommentPage>> {
  if (usesLocalAuth()) {
    const items = LOCAL.filter((c) => c.kind === kind && (state === "live") === !c.deletedAt && (!q || c.text.includes(q) || (c.authorName ?? "").includes(q)));
    return { ok: true, data: { items, total: items.length, page, pageSize: 20 } };
  }
  const query = new URLSearchParams({ kind, state, q, page: String(page) });
  const r = await api<AdminCommentPage>("GET", `/api/admin/comments?${query}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "목록을 불러오지 못했어요.");
}

export async function changeAdminComment(item: Pick<AdminCommentItem, "kind" | "id">, action: "delete" | "restore"): Promise<Loaded<null>> {
  if (usesLocalAuth()) {
    const c = LOCAL.find((x) => x.id === item.id && x.kind === item.kind);
    if (c) Object.assign(c, action === "delete" ? { deletedAt: new Date().toISOString(), deletedByName: "운영자" } : { deletedAt: null, deletedByName: null });
    return { ok: true, data: null };
  }
  const r = await api("POST", `/api/admin/comments/${item.kind}/${encodeURIComponent(item.id)}/${action}`, {});
  return r.ok ? { ok: true, data: null } : failed(r, action === "delete" ? "지우지 못했어요." : "되살리지 못했어요.");
}

export async function loadBannedWords(): Promise<Loaded<string[]>> {
  if (usesLocalAuth()) return { ok: true, data: [...localWords] };
  const r = await api<{ words: string[] }>("GET", "/api/admin/banned-words");
  return r.ok && r.data ? { ok: true, data: r.data.words } : failed(r, "금칙어를 불러오지 못했어요.");
}

export async function saveBannedWords(words: string[]): Promise<Loaded<string[]>> {
  if (usesLocalAuth()) {
    localWords = [...new Set(words.map((w) => w.trim().toLowerCase()).filter(Boolean))];
    return { ok: true, data: [...localWords] };
  }
  const r = await api<{ words: string[] }>("PUT", "/api/admin/banned-words", { words });
  return r.ok && r.data ? { ok: true, data: r.data.words } : failed(r, "저장하지 못했어요.");
}

/** "광고, 스팸 ,광고" → ["광고", "스팸"] minus what is already there (lower-cased, 1–30자만). */
export function splitWords(input: string, existing: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of input.split(",")) {
    const w = raw.trim().toLowerCase();
    if (w && w.length <= BANNED_WORD_MAX && !existing.includes(w) && !out.includes(w)) out.push(w);
  }
  return out;
}
