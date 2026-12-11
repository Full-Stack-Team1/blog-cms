// 운영자 글 관리 (서버 api/admin-posts.ts): 콘솔 위 숫자 3칸과 /moderator/posts 목록·숨기기.
// 서버 모드는 /api/admin/posts. 로컬 로그인 모드(vite dev, 서버 없음)는 더미 글(dummy/blog.ts)로 같은 화면을 써 볼 수 있게
// 하고, 숨기기는 이 탭이 열려 있는 동안만 기억한다.
import { api } from "@/utils/api";
import { POSTS, USERS } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { localOpenReports } from "@/utils/admin-reports";

/** api/admin-posts.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type AdminPostTab = "all" | "public" | "neighbor" | "private" | "locked";
export type AdminPost = {
  id: string;
  title: string;
  slug: string | null;
  authorId: string;
  authorName: string | null;
  visibility: "public" | "neighbor" | "mutual" | "private";
  adminLocked: boolean;
  publishedAt: string;
  openReports: number;
};
export type AdminPostPage = { items: AdminPost[]; total: number; page: number; pageSize: number };
export type AdminPostSummary = { openReports: number; lockedPosts: number; todayPosts: number };

export const ADMIN_POST_TABS: { value: AdminPostTab; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "public", label: "공개" },
  { value: "neighbor", label: "이웃공개" },
  { value: "private", label: "비공개" },
  { value: "locked", label: "운영자가 숨긴 글" },
];

export const VISIBILITY_LABEL: Record<AdminPost["visibility"], string> = {
  public: "공개",
  neighbor: "이웃공개",
  mutual: "서로이웃공개",
  private: "비공개",
};

const PAGE_SIZE = 20;

// ---- 로컬 로그인 모드 ----
const locallyHidden = new Set<string>();

function localPosts(): AdminPost[] {
  return [...POSTS]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((p) => {
      const hidden = locallyHidden.has(p.id);
      return {
        id: p.id,
        title: p.title,
        slug: null,
        authorId: p.userId,
        authorName: USERS[p.userId]?.name ?? null,
        visibility: hidden ? "private" : p.visibility,
        adminLocked: hidden,
        publishedAt: p.at,
        openReports: 0,
      };
    });
}

const inTab = (p: AdminPost, tab: AdminPostTab) =>
  tab === "all" ||
  (tab === "locked" ? p.adminLocked : !p.adminLocked && (tab === "neighbor" ? p.visibility === "neighbor" || p.visibility === "mutual" : p.visibility === tab));

// ---- 서버 ----
export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export async function loadAdminPosts(tab: AdminPostTab, q: string, page: number): Promise<Loaded<AdminPostPage>> {
  if (usesLocalAuth()) {
    const words = q.trim().toLowerCase();
    const all = localPosts().filter((p) => inTab(p, tab) && (!words || `${p.title} ${p.authorName ?? ""}`.toLowerCase().includes(words)));
    return { ok: true, data: { items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: all.length, page, pageSize: PAGE_SIZE } };
  }
  const query = new URLSearchParams({ tab, page: String(page), ...(q.trim() ? { q: q.trim() } : {}) });
  const r = await api<AdminPostPage>("GET", `/api/admin/posts?${query}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "글 목록을 불러오지 못했어요." };
}

export async function loadAdminPostSummary(): Promise<AdminPostSummary | null> {
  if (usesLocalAuth()) {
    const today = new Date().toISOString().slice(0, 10);
    const posts = localPosts();
    return { openReports: localOpenReports(), lockedPosts: posts.filter((p) => p.adminLocked).length, todayPosts: posts.filter((p) => p.publishedAt.startsWith(today)).length };
  }
  const r = await api<AdminPostSummary>("GET", "/api/admin/posts/summary");
  return r.ok && r.data ? r.data : null;
}

/** 숨기기(비공개 + 운영자 잠금) / 숨김 풀기(잠금만 풂, 글은 비공개로 남음). */
export async function setPostHidden(id: string, hidden: boolean): Promise<Loaded<AdminPost>> {
  if (usesLocalAuth()) {
    if (hidden) locallyHidden.add(id);
    else locallyHidden.delete(id);
    const post = localPosts().find((p) => p.id === id);
    return post ? { ok: true, data: post } : { ok: false, error: "글을 찾을 수 없어요." };
  }
  const r = await api<AdminPost>("POST", `/api/admin/posts/${encodeURIComponent(id)}/${hidden ? "hide" : "unhide"}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "바꾸지 못했어요. 잠시 후 다시 해 주세요." };
}
