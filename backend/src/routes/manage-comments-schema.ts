// 댓글 관리·휴지통 입력 검사·응답 모양 (#266, button_action.md 8-13). Kept free of Workers imports so they can be unit-tested.
import { z } from "zod";
import type { ManageComment } from "@api/comments";
import { ApiError } from "../http/errors";

/** Rows per page of the 댓글 관리 · 휴지통 lists. */
export const MANAGE_COMMENTS_PAGE_SIZE = 20;
/** Comments one trash · restore · delete may name. */
export const MANAGE_COMMENT_IDS_MAX = 100;
/** Longest search in characters, the same as 글 관리 (SEARCH_MAX). */
export const MANAGE_COMMENT_SEARCH_MAX = 100;

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);
export const reportPending = () => new ApiError(409, "CONFLICT", "신고 처리 중인 댓글이나 의견은 영구 삭제할 수 없어요.");

/** all · comment 첫 댓글 · reply 댓글의 답글 · opinion 문장 의견과 그 답글 (#622). */
const VIEWS = ["all", "comment", "reply", "opinion"] as const;
export type ManageCommentView = (typeof VIEWS)[number];

export interface ManageCommentsQuery {
  trash: boolean;
  view: ManageCommentView;
  /** Trimmed; undefined when empty. */
  q: string | undefined;
  page: number;
}

/** One query value. Express gives an array for ?a=1&a=2, which no value here accepts. */
function oneValue(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw invalid(`${name}는 한 번만 보내 주세요.`);
  return value;
}

/** GET /api/manage/comments?trash=&view=&q=&page= */
export function parseManageCommentsQuery(query: Record<string, unknown>): ManageCommentsQuery {
  const trash = oneValue(query.trash, "휴지통(trash)") ?? "false";
  if (trash !== "true" && trash !== "false") throw invalid("휴지통(trash)은 true·false로 보내 주세요.");
  const viewText = oneValue(query.view, "보기(view)") ?? "all";
  const view = VIEWS.find((v) => v === viewText);
  if (!view) throw invalid("보기(view)는 all·comment·reply·opinion으로 보내 주세요.");
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  const q = oneValue(query.q, "검색어(q)")?.trim();
  if (q !== undefined && [...q].length > MANAGE_COMMENT_SEARCH_MAX) throw invalid(`검색어는 ${MANAGE_COMMENT_SEARCH_MAX}자까지 쓸 수 있어요.`);
  return { trash: trash === "true", view, q: q === undefined || q === "" ? undefined : q, page: Number(pageText) };
}

/** Body of trash · restore · delete. The same id twice counts once. */
export const ManageCommentIdsBody = z.strictObject({
  ids: z
    .array(z.string({ error: "댓글 id를 글자로 보내 주세요." }).regex(/^[A-Za-z0-9_-]{1,64}$/, "댓글 id가 올바르지 않습니다."), {
      error: "댓글 id를 목록으로 보내 주세요.",
    })
    .min(1, "댓글을 하나 이상 골라 주세요.")
    .max(MANAGE_COMMENT_IDS_MAX, `댓글은 한 번에 ${MANAGE_COMMENT_IDS_MAX}개까지 고를 수 있어요.`)
    .transform((ids) => [...new Set(ids)]),
});

/** A comments or post_opinions row of my posts (manage-comments-sql.ts), joined with the post's title and the writer's nickname. */
export interface ManageCommentRow {
  id: string;
  post_id: string;
  post_title: string;
  parent_id: string | null;
  user_id: string;
  nickname: string | null;
  text: string;
  created_at: string;
  deleted_at: string | null;
  reply_count: number;
  quote: string | null;
}

export function toManageComment(row: ManageCommentRow): ManageComment {
  return {
    id: row.id,
    postId: row.post_id,
    postTitle: row.post_title,
    parentId: row.parent_id,
    userId: row.user_id,
    nickname: row.nickname,
    text: row.text,
    at: row.created_at,
    deletedAt: row.deleted_at,
    replyCount: row.parent_id === null ? row.reply_count : 0,
    quote: row.quote,
  };
}
