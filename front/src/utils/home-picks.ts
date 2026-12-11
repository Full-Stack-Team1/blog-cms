// 홈 글 고르기 (#434, button_action.md 10-8, 서버 api/home-picks.ts). 운영자가 오늘의 블로그 · 핫토픽 묶음 · FOCUS 묶음에 넣을 공개 글을 고른다.
// 저장하면 이 탭의 블로그 홈도 바로 바뀐다(server-data setHomePicks). 로컬 로그인 모드(서버 없음)는 더미 글에서 찾고 이 탭에서만 기억한다.
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";
import { FEATURED, FOCUS, POSTS, USERS } from "@/dummy/blog";
import { applyHomePicks, setHomePicks, type ServerHomePicks } from "@/utils/server-data";

export type CollectionKind = "hot" | "focus";
/** 서버 api/home-picks.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type PickedPost = { id: string; title: string; authorName: string | null; open: boolean };
export type AdminCollection = { kind: CollectionKind; title: string; lead: string; posts: PickedPost[] };
export type AdminHomePicks = { featured: PickedPost[]; collections: AdminCollection[] };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export const FEATURED_MAX = 5;
export const COLLECTIONS_MAX = 5;
export const COLLECTION_POSTS_MAX: Record<CollectionKind, number> = { hot: 3, focus: 5 };
export const COLLECTION_TITLE_MAX = 40;
export const COLLECTION_LEAD_MAX = 100;
export const KIND_LABELS: Record<CollectionKind, string> = { hot: "핫토픽", focus: "FOCUS" };

// ---- 로컬 로그인 모드: 화면 목록(FEATURED·HOT_TOPICS·FOCUS)이 곧 저장한 것 ----
let localHot: { title: string; postIds: string[] }[] = [];
const localPost = (id: string): PickedPost => {
  const p = POSTS.find((x) => x.id === id);
  return { id, title: p?.title ?? "(지워진 글)", authorName: p ? USERS[p.userId]?.name ?? null : null, open: p?.visibility === "public" };
};
const localPicks = (): AdminHomePicks => ({
  featured: FEATURED.map(localPost),
  collections: [
    ...localHot.map((c) => ({ kind: "hot" as const, title: c.title, lead: "", posts: c.postIds.map(localPost) })),
    ...FOCUS.map((c) => ({ kind: "focus" as const, title: c.title, lead: c.lead, posts: c.postIds.map(localPost) })),
  ],
});

export async function loadAdminHomePicks(): Promise<Loaded<AdminHomePicks>> {
  if (usesLocalAuth()) return { ok: true, data: localPicks() };
  const r = await api<AdminHomePicks>("GET", "/api/admin/home-picks");
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "고른 글을 불러오지 못했어요." };
}

export async function saveHomePicks(p: AdminHomePicks): Promise<Loaded<AdminHomePicks>> {
  const body = {
    featured: p.featured.map((x) => x.id),
    collections: p.collections.map((c) => ({ kind: c.kind, title: c.title, lead: c.kind === "focus" ? c.lead : "", postIds: c.posts.map((x) => x.id) })),
  };
  if (usesLocalAuth()) {
    localHot = body.collections.filter((c) => c.kind === "hot").map((c) => ({ title: c.title.trim(), postIds: c.postIds }));
    setHomePicks({
      featured: body.featured,
      hot: localHot,
      focus: body.collections.filter((c) => c.kind === "focus").map((c) => ({ title: c.title.trim(), lead: c.lead.trim(), postIds: c.postIds })),
    });
    return { ok: true, data: localPicks() };
  }
  const r = await api<AdminHomePicks>("PUT", "/api/admin/home-picks", body);
  if (!r.ok || !r.data) return { ok: false, error: r.fields[0]?.message ?? r.error ?? "저장하지 못했어요." };
  // 이 탭의 블로그 홈도 새로: 공개 글 모양으로 다시 읽는다.
  const home = await api<ServerHomePicks>("GET", "/api/home/picks");
  if (home.ok && home.data) applyHomePicks(home.data);
  return { ok: true, data: r.data };
}

type SearchItem = { id: string; title: string; author: { nickname: string | null; loginId: string | null } };
/** 고를 글 찾기: 공개 글(검색 허용) 제목·내용에서, 새 글부터 20개. */
export async function findPickablePosts(q: string): Promise<Loaded<PickedPost[]>> {
  const words = q.trim();
  if (usesLocalAuth()) {
    const found = POSTS.filter((p) => p.visibility === "public" && p.title.includes(words)).slice(0, 20);
    return { ok: true, data: found.map((p) => localPost(p.id)) };
  }
  const r = await api<SearchItem[]>("GET", `/api/search?${new URLSearchParams(words ? { q: words } : {})}`);
  if (!r.ok || !r.data) return { ok: false, error: r.error ?? "글을 찾지 못했어요." };
  return { ok: true, data: r.data.map((i) => ({ id: i.id, title: i.title, authorName: i.author.nickname ?? i.author.loginId, open: true })) };
}
