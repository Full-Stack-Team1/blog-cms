// blog's issue 게시판 (api/issues.ts, #433) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { IssueComment, IssueDetail, IssueSummary } from "@api/issues";
import { ApiError } from "../http/errors";

export const ISSUE_PAGE_SIZE = 10;
export const ADMIN_ISSUE_PAGE_SIZE = 20;
export const ISSUE_TITLE_MAX = 100;
export const ISSUE_BODY_MAX = 20000;
export const ISSUE_COMMENT_MAX = 1000;

export const issueNotFound = () => new ApiError(404, "NOT_FOUND", "글을 찾을 수 없어요.");
export const commentNotFound = () => new ApiError(404, "NOT_FOUND", "댓글을 찾을 수 없어요.");
export const commentsClosed = () => new ApiError(403, "FORBIDDEN", "이 글은 댓글을 받지 않아요.");
export const notYourComment = () => new ApiError(403, "FORBIDDEN", "내 댓글만 지울 수 있어요.");

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** Ids made by crypto.randomUUID(); anything else is 404 without a query. */
export function parseIssueId(value: string): string {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(value)) throw issueNotFound();
  return value;
}

/** ?page= (1 when missing). */
export function parsePage(value: unknown): number {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  return Number(value);
}

const text = (name: string, max: number) =>
  z
    .string({ message: `${name}을 적어 주세요.` })
    .transform((s) => s.trim())
    .pipe(z.string().min(1, `${name}을 적어 주세요.`).max(max, `${name}은 ${max}자까지 쓸 수 있어요.`));

/** POST·PATCH /api/admin/issues body. */
export const IssueBody = z.strictObject({
  title: text("제목", ISSUE_TITLE_MAX),
  body: text("본문", ISSUE_BODY_MAX),
  commentsAllowed: z.boolean({ message: "댓글 허용(commentsAllowed)은 true나 false로 보내 주세요." }),
  pinned: z.boolean({ message: "위에 고정(pinned)은 true나 false로 보내 주세요." }).default(false),
});

/** POST /api/issues/:id/comments body. */
export const IssueCommentBody = z.strictObject({ body: text("댓글", ISSUE_COMMENT_MAX) });

export const ISSUE_SUMMARY_COLUMNS = `i.id, i.title, i.comments_allowed, i.pinned, i.created_at, i.updated_at,
  (SELECT count(*) FROM site_issue_comments c WHERE c.issue_id = i.id AND c.deleted_at IS NULL) AS comment_count`;

export interface IssueRow {
  id: string;
  title: string;
  comments_allowed: number;
  pinned: number;
  created_at: string;
  updated_at: string;
  comment_count: number;
}
export interface IssueDetailRow extends Omit<IssueRow, "comment_count"> {
  body: string;
}
export interface IssueCommentRow {
  id: string;
  author_id: string;
  nickname: string | null;
  login_id: string | null;
  body: string;
  created_at: string;
}

export const toIssueSummary = (r: IssueRow): IssueSummary => ({
  id: r.id,
  title: r.title,
  commentsAllowed: r.comments_allowed === 1,
  pinned: r.pinned === 1,
  commentCount: r.comment_count,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const toIssueComment = (r: IssueCommentRow, me: string | null): IssueComment => ({
  id: r.id,
  authorId: r.author_id,
  authorName: r.nickname ?? r.login_id,
  body: r.body,
  createdAt: r.created_at,
  mine: me !== null && r.author_id === me,
});

export const toIssueDetail = (r: IssueDetailRow, comments: IssueCommentRow[], me: string | null): IssueDetail => ({
  id: r.id,
  title: r.title,
  body: r.body,
  commentsAllowed: r.comments_allowed === 1,
  pinned: r.pinned === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  comments: comments.map((c) => toIssueComment(c, me)),
});
