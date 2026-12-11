// 운영자 글 관리 (api/admin-posts.ts) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { AdminPost, AdminPostPage, AdminPostTab, AdminScheduledDetail, AdminScheduledPost } from "@api/admin-posts";
import { ApiError } from "../http/errors";
import { SEARCH_MAX } from "./posts-schema";

export const ADMIN_POSTS_PAGE_SIZE = 20;
export const ADMIN_POST_TABS = ["all", "public", "neighbor", "private", "locked"] as const satisfies readonly AdminPostTab[];

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);
export const adminPostNotFound = () => new ApiError(404, "NOT_FOUND", "글을 찾을 수 없어요.");

/** Published, not deleted posts (not 페이지·서식, 0008 kind). The hidden ones are private, so "locked" is a tab of its own. */
export const LISTED = "p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.kind = 'post'";

/** Each tab as SQL on posts p. 공개·이웃공개·비공개 leave out the hidden posts, which have their own tab. */
export const TAB_SQL: Record<AdminPostTab, string> = {
  all: "1 = 1",
  public: "p.visibility = 'public' AND p.admin_locked = 0",
  neighbor: "p.visibility IN ('neighbor', 'mutual') AND p.admin_locked = 0",
  private: "p.visibility = 'private' AND p.admin_locked = 0",
  locked: "p.admin_locked = 1",
};

/** q in the title or the author's nickname·아이디 (instr, not LIKE, as admin-users.ts explains). */
export const MATCHES = "(instr(lower(p.title), lower(?)) > 0 OR instr(lower(u.nickname), lower(?)) > 0 OR instr(lower(u.login_id), lower(?)) > 0)";

function oneValue(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw invalid(`${name}는 한 번만 보내 주세요.`);
  return value;
}

export interface AdminPostsQuery {
  tab: AdminPostTab;
  q: string | undefined;
  page: number;
}

/** GET /api/admin/posts?tab=&q=&page= */
export function parseAdminPostsQuery(query: Record<string, unknown>): AdminPostsQuery {
  const tab = oneValue(query.tab, "탭(tab)") ?? "all";
  if (!(ADMIN_POST_TABS as readonly string[]).includes(tab)) throw invalid("탭(tab)은 all·public·neighbor·private·locked 중 하나로 보내 주세요.");
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  const q = oneValue(query.q, "검색어(q)")?.trim();
  if (q !== undefined && q.length > SEARCH_MAX) throw invalid(`검색어는 ${SEARCH_MAX}자까지 쓸 수 있어요.`);
  return { tab: tab as AdminPostTab, q: q === undefined || q === "" ? undefined : q, page: Number(pageText) };
}

export const ADMIN_POST_COLUMNS = `p.id, p.title, p.slug, p.author_id, coalesce(u.nickname, u.login_id) AS author_name, p.visibility,
  p.admin_locked, p.published_at,
  (SELECT count(*) FROM reports r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.status = 'pending') AS open_reports`;

export interface AdminPostRow {
  id: string;
  title: string;
  slug: string | null;
  author_id: string;
  author_name: string | null;
  visibility: AdminPost["visibility"];
  admin_locked: number;
  published_at: string;
  open_reports: number;
}

export const toAdminPost = (r: AdminPostRow): AdminPost => ({
  id: r.id,
  title: r.title,
  slug: r.slug,
  authorId: r.author_id,
  authorName: r.author_name,
  visibility: r.visibility,
  adminLocked: r.admin_locked === 1,
  publishedAt: r.published_at,
  openReports: r.open_reports,
});

export const toAdminPostPage = (rows: AdminPostRow[], total: number, page: number): AdminPostPage => ({
  items: rows.map(toAdminPost),
  total,
  page,
  pageSize: ADMIN_POSTS_PAGE_SIZE,
});

/** 한국 시각 오늘 0시를 UTC ISO 문자열로(published_at과 견준다). */
export function kstTodayStart(now: Date): string {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  return new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - 9 * 3600_000).toISOString();
}

// ---- 예약 발행 (운영자가 보고 취소) ----

export const SCHEDULE_CANCEL_REASON_MIN = 5;
export const SCHEDULE_CANCEL_REASON_MAX = 500;
export const SCHEDULE_CANCEL_IDS_MAX = 100;

/** 예약이 걸린 글: 임시저장, publish_at 있음, 휴지통 아님(페이지·서식은 예약할 수 없다, #318). */
export const SCHEDULED = "p.status = 'DRAFT' AND p.publish_at IS NOT NULL AND p.deleted_at IS NULL";

export const SCHEDULED_COLUMNS = `p.id, p.title, p.author_id, coalesce(u.nickname, u.login_id) AS author_name, p.visibility,
  c.name AS category_name, p.publish_at, p.updated_at`;
export const SCHEDULED_FROM = "FROM posts p LEFT JOIN users u ON u.id = p.author_id LEFT JOIN categories c ON c.id = p.category_id";

export interface ScheduledRow {
  id: string;
  title: string;
  author_id: string;
  author_name: string | null;
  visibility: AdminScheduledPost["visibility"];
  category_name: string | null;
  publish_at: string;
  updated_at: string;
  content?: string;
}

export const toScheduledPost = (r: ScheduledRow): AdminScheduledPost => ({
  id: r.id,
  title: r.title,
  authorId: r.author_id,
  authorName: r.author_name,
  visibility: r.visibility,
  categoryName: r.category_name,
  publishAt: r.publish_at,
  updatedAt: r.updated_at,
});

export function toScheduledDetail(r: ScheduledRow): AdminScheduledDetail {
  let doc: unknown = { type: "doc", content: [] };
  try {
    doc = JSON.parse(r.content ?? "");
  } catch {
    // content is json_valid by its CHECK; an unreadable one shows as an empty body
  }
  return { ...toScheduledPost(r), doc };
}

/** GET /api/admin/posts/scheduled?page= */
export function parseScheduledQuery(query: Record<string, unknown>): number {
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  return Number(pageText);
}

export const CancelSchedulesBody = z.strictObject({
  ids: z
    .array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, { message: "글 id가 올바르지 않습니다." }), { message: "취소할 글(ids)을 골라 주세요." })
    .min(1, { message: "취소할 글을 하나 이상 골라 주세요." })
    .max(SCHEDULE_CANCEL_IDS_MAX, { message: `한 번에 ${SCHEDULE_CANCEL_IDS_MAX}개까지 취소할 수 있어요.` })
    .transform((ids) => [...new Set(ids)]),
  reason: z
    .string({ message: "취소 사유를 적어 주세요." })
    .trim()
    .refine((v) => [...v].length >= SCHEDULE_CANCEL_REASON_MIN, { message: `취소 사유를 ${SCHEDULE_CANCEL_REASON_MIN}자 이상 써 주세요.` })
    .refine((v) => [...v].length <= SCHEDULE_CANCEL_REASON_MAX, { message: `취소 사유는 ${SCHEDULE_CANCEL_REASON_MAX}자까지 쓸 수 있어요.` }),
});

export const nothingToCancel = () => new ApiError(404, "NOT_FOUND", "취소할 예약 글이 없어요.");
export const scheduledNotFound = () => new ApiError(404, "NOT_FOUND", "예약된 글을 찾을 수 없어요.");

/** 작성자에게 보내는 쪽지(0037). 예약 시각은 한국 시각으로 적는다. */
export function cancelNote(title: string, publishAt: string, reason: string): { title: string; body: string } {
  const kst = new Date(new Date(publishAt).getTime() + 9 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const when = `${kst.getUTCFullYear()}.${pad(kst.getUTCMonth() + 1)}.${pad(kst.getUTCDate())} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`;
  return {
    title: "예약 발행이 운영자에 의해 취소되었어요",
    body: `「${title || "제목 없음"}」(${when} 예약)의 예약 발행을 운영자가 취소했어요.\n\n취소 사유: ${reason}\n\n글은 임시저장에 그대로 남아 있어요. 고친 뒤 다시 발행하거나 예약할 수 있어요.`,
  };
}
