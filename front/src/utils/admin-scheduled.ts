// 운영자 예약 발행 (서버 api/admin-posts.ts AdminScheduledPost): 회원들이 걸어 둔 예약 글을 보고, 골라서 사유를 적어 취소한다.
// 서버 모드는 GET /api/admin/posts/scheduled(?page=), GET /api/admin/posts/scheduled/:id, POST /api/admin/posts/scheduled/cancel.
// 로컬 로그인 모드(vite dev, 서버 없음)는 아래 더미 예약 글로 같은 화면을 써 볼 수 있고, 취소는 이 탭이 열려 있는 동안만 기억한다.
import type { JSONContent } from "@tiptap/core";
import { api } from "@/utils/api";
import { USERS } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";

/** api/admin-posts.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type ScheduledVisibility = "public" | "neighbor" | "mutual" | "private" | "protected";
export type AdminScheduledPost = {
  id: string;
  title: string;
  authorId: string;
  authorName: string | null;
  visibility: ScheduledVisibility;
  categoryName: string | null;
  publishAt: string;
  updatedAt: string;
};
export type AdminScheduledDetail = AdminScheduledPost & { doc: JSONContent };
export type AdminScheduledPage = { items: AdminScheduledPost[]; total: number; page: number; pageSize: number };

export const SCHEDULED_VISIBILITY_LABEL: Record<ScheduledVisibility, string> = {
  public: "공개",
  neighbor: "이웃공개",
  mutual: "서로이웃공개",
  private: "비공개",
  protected: "보호",
};
/** 서버 admin-posts-schema.ts와 같은 사유 길이. */
export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 500;
/** 사유 칸에 넣어 주는 자주 쓰는 사유(고른 뒤 더 적을 수 있다). */
export const CANCEL_REASON_PRESETS = ["운영정책 위반", "광고·홍보성 글", "저작권 침해 우려", "개인정보 노출", "욕설·혐오 표현"];

const PAGE_SIZE = 20;
const HOUR = 3600_000;

// ---- 로컬 더미 (vite dev) ----

const para = (...lines: string[]): JSONContent => ({
  type: "doc",
  content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});
type LocalScheduled = Omit<AdminScheduledDetail, "authorName" | "publishAt" | "updatedAt"> & { inHours: number; editedHoursAgo: number };
const LOCAL: LocalScheduled[] = [
  { id: "sp1", title: "제주 동쪽 해안도로 3박 4일 코스", authorId: "hana", visibility: "public", categoryName: "국내여행", inHours: 2, editedHoursAgo: 1,
    doc: para("성산에서 시작해 세화까지, 해안도로를 따라 달린 3박 4일 기록이에요.", "첫날은 비가 와서 카페에서 오래 머물렀어요.") },
  { id: "sp2", title: "🔥 오늘만 90% 할인! 아래 링크로 바로 가입하세요", authorId: "minjun", visibility: "public", categoryName: null, inHours: 5, editedHoursAgo: 3,
    doc: para("지금 가입하면 포인트 10만 점을 드려요!", "카톡 오픈채팅 문의: open.kakao.example/abc123", "선착순 100명, 놓치지 마세요!!!") },
  { id: "sp3", title: "리액트 19 use 훅 정리", authorId: "minjun", visibility: "public", categoryName: "개발", inHours: 9, editedHoursAgo: 20,
    doc: para("use 훅은 Promise와 Context를 읽을 수 있어요.", "Suspense와 같이 쓰면 로딩 상태를 따로 두지 않아도 돼요.") },
  { id: "sp4", title: "주말 집밥 – 된장찌개와 계란말이", authorId: "seoyeon", visibility: "neighbor", categoryName: "집밥", inHours: 22, editedHoursAgo: 5,
    doc: para("된장은 마지막에 풀어야 향이 살아요.", "계란말이는 약불에서 천천히!") },
  { id: "sp5", title: "우리 반 친구 연락처 모음(공유용)", authorId: "jiho", visibility: "public", categoryName: "일상", inHours: 30, editedHoursAgo: 2,
    doc: para("김OO 010-1234-5678 / 서울시 ○○구 ○○로 12", "이OO 010-9876-5432 / 학교 앞 아파트 101동", "필요한 사람 가져가세요.") },
  { id: "sp6", title: "필름 카메라로 찍은 가을 골목", authorId: "jiho", visibility: "mutual", categoryName: "사진", inHours: 48, editedHoursAgo: 30,
    doc: para("포트라 400으로 찍은 서촌 골목 사진들이에요.", "빛이 낮게 깔리는 오후 4시가 제일 좋았어요.") },
  { id: "sp7", title: "드라마 ○○ 12화 전체 대본 올려요", authorId: "hana", visibility: "public", categoryName: "일상", inHours: 72, editedHoursAgo: 6,
    doc: para("방송사 대본집을 그대로 옮겨 적었어요.", "(이하 대본 전체 …)") },
  { id: "sp8", title: "비밀 일기 – 이직 고민", authorId: "seoyeon", visibility: "protected", categoryName: null, inHours: 120, editedHoursAgo: 48,
    doc: para("요즘 회사를 옮길지 계속 고민 중이에요.") },
  { id: "sp9", title: "연말 결산: 올해 읽은 책 12권", authorId: "hana", visibility: "public", categoryName: "책", inHours: 240, editedHoursAgo: 72,
    doc: para("올해는 한 달에 한 권을 목표로 했어요.", "가장 좋았던 책은 …") },
];
/** 이 탭에서 취소한 더미 예약 글. */
const localCanceled = new Set<string>();
/** 더미 시각은 처음 부를 때를 기준으로 한 번 정한다(목록과 상세가 같은 시각을 보이도록). */
let localBase: number | null = null;

function localPost(p: LocalScheduled): AdminScheduledDetail {
  localBase ??= Date.now();
  const { inHours, editedHoursAgo, ...rest } = p;
  return {
    ...rest,
    authorName: USERS[p.authorId]?.name ?? null,
    publishAt: new Date(localBase + inHours * HOUR).toISOString(),
    updatedAt: new Date(localBase - editedHoursAgo * HOUR).toISOString(),
  };
}
const localList = () => LOCAL.filter((p) => !localCanceled.has(p.id)).map(localPost);
const strip = ({ doc: _doc, ...post }: AdminScheduledDetail): AdminScheduledPost => post;

// ---- 서버·로컬 공통 ----

type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export async function loadScheduledPosts(page: number): Promise<Loaded<AdminScheduledPage>> {
  if (usesLocalAuth()) {
    const all = localList();
    return { ok: true, data: { items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(strip), total: all.length, page, pageSize: PAGE_SIZE } };
  }
  const r = await api<AdminScheduledPage>("GET", `/api/admin/posts/scheduled?page=${page}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "예약 글을 불러오지 못했어요." };
}

export async function loadScheduledPost(id: string): Promise<Loaded<AdminScheduledDetail>> {
  if (usesLocalAuth()) {
    const p = localList().find((x) => x.id === id);
    return p ? { ok: true, data: p } : { ok: false, error: "예약된 글을 찾을 수 없어요." };
  }
  const r = await api<AdminScheduledDetail>("GET", `/api/admin/posts/scheduled/${encodeURIComponent(id)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "예약된 글을 찾을 수 없어요." };
}

/** 고른 글의 예약 취소. 성공하면 실제로 취소된 글 id(그 사이 발행된 글은 빠짐), 실패하면 서버 문구. */
export async function cancelSchedules(ids: string[], reason: string): Promise<Loaded<string[]>> {
  const text = reason.trim();
  if ([...text].length < CANCEL_REASON_MIN) return { ok: false, error: `취소 사유를 ${CANCEL_REASON_MIN}자 이상 써 주세요.` };
  if (usesLocalAuth()) {
    const live = new Set(localList().map((p) => p.id));
    const canceled = ids.filter((id) => live.has(id));
    if (canceled.length === 0) return { ok: false, error: "취소할 예약 글이 없어요." };
    canceled.forEach((id) => localCanceled.add(id));
    return { ok: true, data: canceled };
  }
  const r = await api<{ canceled: string[] }>("POST", "/api/admin/posts/scheduled/cancel", { ids, reason: text });
  return r.ok && r.data ? { ok: true, data: r.data.canceled } : { ok: false, error: r.fields[0]?.message ?? r.error ?? "예약을 취소하지 못했어요." };
}

/** "2시간 뒤" · "3일 뒤" (예약 시각까지 남은 때). 지났으면 "곧 발행". */
export function untilText(iso: string, now = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "곧 발행";
  const hours = Math.round(ms / HOUR);
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60_000))}분 뒤`;
  if (hours < 24) return `${hours}시간 뒤`;
  return `${Math.round(hours / 24)}일 뒤`;
}
