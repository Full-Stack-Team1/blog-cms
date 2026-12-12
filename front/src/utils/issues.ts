// blog's issue 게시판 (#433, button_action.md 8-18·10-7, 서버 api/issues.ts). 운영자가 올리는 블로그 소식과 회원 댓글.
// 로컬 로그인 모드(vite dev, 서버 없음)는 더미 소식 2개로 같은 화면을 쓰고, 쓰기는 이 탭에서만 기억한다.
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";

/** 서버 api/issues.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type IssueSummary = { id: string; title: string; commentsAllowed: boolean; pinned: boolean; commentCount: number; createdAt: string; updatedAt: string };
export type IssuePage = { items: IssueSummary[]; total: number; page: number; pageSize: number };
export type IssueComment = { id: string; authorId: string; authorName: string | null; body: string; createdAt: string; mine: boolean };
export type IssueDetail = { id: string; title: string; body: string; commentsAllowed: boolean; pinned: boolean; createdAt: string; updatedAt: string; comments: IssueComment[] };
export type IssueInput = { title: string; body: string; commentsAllowed: boolean; pinned: boolean };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export const ISSUE_TITLE_MAX = 100;
export const ISSUE_BODY_MAX = 20000;
export const ISSUE_COMMENT_MAX = 1000;

const failed = <T>(r: { error: string | null; status: number; fields: { message: string }[] }, fallback: string): Loaded<T> => ({
  ok: false,
  error: r.fields[0]?.message ?? r.error ?? fallback,
  status: r.status,
});

// ---- 로컬 로그인 모드 ----
const LOCAL: IssueDetail[] = [
  {
    id: "issue-2", title: "blog's issue 게시판을 열었어요", body: "블로그를 어떻게 고쳤는지, 어떤 기능이 새로 생겼는지 이곳에서 알려 드려요.\n궁금한 점은 댓글로 남겨 주세요.",
    commentsAllowed: true, pinned: false, createdAt: "2026-12-12T01:00:00.000Z", updatedAt: "2026-12-12T01:00:00.000Z", comments: [],
  },
  {
    id: "issue-1", title: "예약 발행을 시작했어요", body: "글쓰기 발행 창에서 [예약]을 누르면 5분 뒤부터 1년 안의 시각에 글이 올라가요.",
    commentsAllowed: false, pinned: false, createdAt: "2026-12-11T09:00:00.000Z", updatedAt: "2026-12-11T09:00:00.000Z", comments: [],
  },
];
const summary = (i: IssueDetail): IssueSummary => ({
  id: i.id, title: i.title, commentsAllowed: i.commentsAllowed, pinned: i.pinned, commentCount: i.comments.length, createdAt: i.createdAt, updatedAt: i.updatedAt,
});
/** 서버처럼 고정 글 먼저, 그다음 새 글부터(#434). */
const ordered = () => [...LOCAL].sort((a, c) => Number(c.pinned) - Number(a.pinned) || c.createdAt.localeCompare(a.createdAt));
const localPage = (page: number, pageSize: number): IssuePage => ({
  items: ordered().slice((page - 1) * pageSize, page * pageSize).map(summary), total: LOCAL.length, page, pageSize,
});
const localFind = (id: string): Loaded<IssueDetail> => {
  const found = LOCAL.find((i) => i.id === id);
  return found ? { ok: true, data: structuredClone(found) } : { ok: false, error: "글을 찾을 수 없어요.", status: 404 };
};

// ---- 회원 ----
export async function loadIssues(page: number): Promise<Loaded<IssuePage>> {
  if (usesLocalAuth()) return { ok: true, data: localPage(page, 10) };
  const r = await api<IssuePage>("GET", `/api/issues?page=${page}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "소식을 불러오지 못했어요.");
}

/**
 * 블로그 홈 맨 위 한 줄 소식(고정 글, 없으면 최신 글). 첫 화면을 그리기 전에 받아 두어(server-data의 loadSession·loadGuestHome)
 * 줄이 늦게 나타나며 아래 칸을 밀어내지 않게 한다(Lighthouse CLS, #456). undefined = 아직 모름, null = 소식 없음.
 */
let homeIssue: IssueSummary | null | undefined;
export const knownHomeIssue = () => homeIssue;
export async function loadHomeIssue(): Promise<IssueSummary | null> {
  const r = await loadIssues(1);
  if (r.ok) homeIssue = r.data.items[0] ?? null;
  return homeIssue ?? null;
}

export async function loadIssue(id: string): Promise<Loaded<IssueDetail>> {
  if (usesLocalAuth()) return localFind(id);
  const r = await api<IssueDetail>("GET", `/api/issues/${encodeURIComponent(id)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "글을 불러오지 못했어요.");
}

export async function addIssueComment(id: string, body: string): Promise<Loaded<IssueComment>> {
  if (usesLocalAuth()) {
    const issue = LOCAL.find((i) => i.id === id);
    if (!issue) return { ok: false, error: "글을 찾을 수 없어요." };
    if (!issue.commentsAllowed) return { ok: false, error: "이 글은 댓글을 받지 않아요." };
    const c: IssueComment = { id: crypto.randomUUID(), authorId: "me", authorName: "나", body: body.trim(), createdAt: new Date().toISOString(), mine: true };
    issue.comments.push(c);
    return { ok: true, data: c };
  }
  const r = await api<IssueComment>("POST", `/api/issues/${encodeURIComponent(id)}/comments`, { body });
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "댓글을 달지 못했어요.");
}

export async function deleteIssueComment(id: string, commentId: string): Promise<Loaded<{ id: string }>> {
  if (usesLocalAuth()) {
    const issue = LOCAL.find((i) => i.id === id);
    if (issue) issue.comments = issue.comments.filter((c) => c.id !== commentId);
    return { ok: true, data: { id: commentId } };
  }
  const r = await api<{ id: string }>("DELETE", `/api/issues/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "댓글을 지우지 못했어요.");
}

// ---- 운영자 ----
export async function loadAdminIssues(page: number): Promise<Loaded<IssuePage>> {
  if (usesLocalAuth()) return { ok: true, data: localPage(page, 20) };
  const r = await api<IssuePage>("GET", `/api/admin/issues?page=${page}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "소식을 불러오지 못했어요.");
}

/** id가 없으면 새 글, 있으면 그 글을 고친다. */
export async function saveIssue(id: string | null, input: IssueInput): Promise<Loaded<IssueDetail>> {
  if (usesLocalAuth()) {
    const now = new Date().toISOString();
    if (id) {
      const issue = LOCAL.find((i) => i.id === id);
      if (!issue) return { ok: false, error: "글을 찾을 수 없어요." };
      Object.assign(issue, { title: input.title.trim(), body: input.body.trim(), commentsAllowed: input.commentsAllowed, pinned: input.pinned, updatedAt: now });
      return localFind(id);
    }
    const issue: IssueDetail = { id: crypto.randomUUID(), title: input.title.trim(), body: input.body.trim(), commentsAllowed: input.commentsAllowed, pinned: input.pinned, createdAt: now, updatedAt: now, comments: [] };
    LOCAL.unshift(issue);
    return localFind(issue.id);
  }
  const r = id
    ? await api<IssueDetail>("PATCH", `/api/admin/issues/${encodeURIComponent(id)}`, input)
    : await api<IssueDetail>("POST", "/api/admin/issues", input);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "저장하지 못했어요.");
}

export async function deleteIssue(id: string): Promise<Loaded<{ id: string }>> {
  if (usesLocalAuth()) {
    const at = LOCAL.findIndex((i) => i.id === id);
    if (at >= 0) LOCAL.splice(at, 1);
    return { ok: true, data: { id } };
  }
  const r = await api<{ id: string }>("DELETE", `/api/admin/issues/${encodeURIComponent(id)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "지우지 못했어요.");
}

/** 날짜 "2026.12.12" (한국 시각). */
export const issueDate = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)).replace(/\.\s?/g, ".").replace(/\.$/, "");
