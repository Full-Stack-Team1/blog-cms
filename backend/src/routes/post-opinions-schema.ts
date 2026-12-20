// 문장 의견 입력 검사·목록 모양 (#610, button_action.md 8-20). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { Opinion, OpinionThread } from "@api/opinions";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";
import { canDeleteComment, type Viewer } from "./comments-schema";

/** Same numbers as the CHECKs of 0046. */
export const OPINION_TEXT_MAX = 1000;
export const OPINION_QUOTE_MAX = 500;
export const OPINION_SIDE_MAX = 40;
export const OPINION_PAGE_SIZE = 50;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
/** One 404 for a missing opinion and one on a post the viewer cannot read, so it does not tell that one exists. */
export const opinionNotFound = () => new ApiError(404, "NOT_FOUND", "의견을 찾을 수 없어요.");
export const opinionParentNotFound = () => new ApiError(400, "VALIDATION_FAILED", "답글을 달 의견을 찾을 수 없어요.");
export const quoteNotInPost = () => new ApiError(400, "VALIDATION_FAILED", "고른 문장이 글에 없어요. 글이 바뀌었으면 새로고침한 뒤 다시 골라 주세요.");

export function parseOpinionId(value: string): string {
  if (!ID_PATTERN.test(value)) throw opinionNotFound();
  return value;
}

/** Code points, as SQLite length() counts them. */
const characters = (value: string) => [...value].length;
const side = z.string({ error: "문장 앞뒤 글자를 글자로 보내 주세요." }).refine((v) => characters(v) <= OPINION_SIDE_MAX, `문장 앞뒤 글자는 ${OPINION_SIDE_MAX}자까지예요.`);

export const CreateOpinionBody = z
  .strictObject({
    text: z
      .string({ error: "의견을 글자로 보내 주세요." })
      .trim()
      .refine((v) => characters(v) >= 1, "의견을 입력해 주세요.")
      .refine((v) => characters(v) <= OPINION_TEXT_MAX, `의견은 ${OPINION_TEXT_MAX}자까지 쓸 수 있어요.`),
    anchor: z
      .strictObject({
        quote: z
          .string({ error: "의견을 달 문장을 골라 주세요." })
          .refine((v) => v.trim() !== "", "의견을 달 문장을 골라 주세요.")
          .refine((v) => characters(v) <= OPINION_QUOTE_MAX, `문장은 ${OPINION_QUOTE_MAX}자까지 고를 수 있어요.`),
        before: side,
        after: side,
      })
      .optional(),
    parentId: z.string().regex(ID_PATTERN, "답글을 달 의견을 찾을 수 없어요.").optional(),
  })
  .refine((v) => (v.anchor === undefined) !== (v.parentId === undefined), "문장에 다는 의견인지 답글인지 하나만 보내 주세요.");

/** Spaces and line breaks differ between the screen and plain_text, so both are compared without them. */
const squash = (value: string) => value.replace(/\s+/gu, "");
export const quoteIsInPost = (plainText: string, quote: string) => squash(plainText).includes(squash(quote));

export interface OpinionRow {
  id: string;
  post_id: string;
  user_id: string;
  parent_id: string | null;
  quote: string;
  before_text: string;
  after_text: string;
  text: string;
  created_at: string;
  deleted_at: string | null;
  nickname: string | null;
}

export function toOpinion(row: OpinionRow, postOwner: string, viewer: Viewer): Opinion {
  const deleted = row.deleted_at !== null;
  return {
    id: row.id,
    author: deleted ? null : { id: row.user_id, nickname: row.nickname },
    text: deleted ? "" : row.text,
    createdAt: row.created_at,
    deleted,
    canDelete: canDeleteComment(row, postOwner, viewer),
    canReport: !deleted && viewer.id !== null && viewer.id !== row.user_id,
  };
}

/** One page: `tops` one past the page, `replies` the live replies of the page. A deleted opinion without replies is left out. */
export function toOpinionPage(tops: OpinionRow[], replies: OpinionRow[], postOwner: string, viewer: Viewer): { threads: OpinionThread[]; nextCursor: string | null } {
  const page = tops.slice(0, OPINION_PAGE_SIZE);
  const threads = page
    .map((top) => ({
      ...toOpinion(top, postOwner, viewer),
      anchor: { quote: top.quote, before: top.before_text, after: top.after_text },
      replies: replies.filter((r) => r.parent_id === top.id).map((r) => toOpinion(r, postOwner, viewer)),
    }))
    .filter((t) => !t.deleted || t.replies.length > 0);
  const last = page.at(-1);
  return { threads, nextCursor: tops.length > OPINION_PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null };
}

const COLUMNS = "o.id, o.post_id, o.user_id, o.parent_id, o.quote, o.before_text, o.after_text, o.text, o.created_at, o.deleted_at, u.nickname";

/** First opinions of a post, oldest first. Binds: post id, [cursor.at, cursor.id], limit. */
export const opinionTopsSql = (withCursor: boolean) =>
  `SELECT ${COLUMNS} FROM post_opinions o LEFT JOIN users u ON u.id = o.user_id
    WHERE o.post_id = ? AND o.parent_id IS NULL ${withCursor ? "AND (o.created_at, o.id) > (?, ?)" : ""}
      AND (o.deleted_at IS NULL OR EXISTS (
            SELECT 1 FROM post_opinions r WHERE r.post_id = o.post_id AND r.parent_id = o.id AND r.deleted_at IS NULL))
    ORDER BY o.created_at, o.id LIMIT ?`;

/** Live replies of these opinions (ids as one JSON value), oldest first. Binds: post id, JSON ids. */
export const OPINION_REPLIES_SQL =
  `SELECT ${COLUMNS} FROM post_opinions o LEFT JOIN users u ON u.id = o.user_id
    WHERE o.post_id = ? AND o.parent_id IN (SELECT value FROM json_each(?)) AND o.deleted_at IS NULL
    ORDER BY o.created_at, o.id`;

/**
 * The INSERT checks the post and the parent again, so nothing is saved on a post closed or trashed after the checks.
 * Binds: the row's columns, then post id, parent id, parent id, post id.
 */
export const INSERT_OPINION_SQL =
  `INSERT INTO post_opinions (id, post_id, user_id, parent_id, quote, before_text, after_text, text, created_at, deleted_at, deleted_by, spam)
   SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM posts WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND allow_comment = 1)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM post_opinions WHERE id = ? AND post_id = ? AND parent_id IS NULL))`;
