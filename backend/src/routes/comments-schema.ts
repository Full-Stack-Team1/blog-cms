// 댓글 입력 검사·권한 판단·목록 모양 (#140). Kept free of Workers imports so they can be unit-tested.
import { z } from "zod";
import type { Comment, CommentThread, MyPostComment } from "@api/comments";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";
import { canRead, type NeighborFlags } from "./posts-schema";
import type { PostVisibility } from "@api/posts";
import type { CommentAudience } from "@api/blog-settings";

/** First comments per page; each comes with all its replies. */
export const COMMENT_PAGE_SIZE = 50;
/** comments.text CHECK and button_action.md 8-3. */
export const COMMENT_TEXT_MAX = 3000;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const commentNotFound = () => new ApiError(404, "NOT_FOUND", "댓글을 찾을 수 없어요.");
export const parentNotFound = () => new ApiError(400, "VALIDATION_FAILED", "답글을 달 댓글을 찾을 수 없어요.");
export const commentsClosed = () => new ApiError(403, "FORBIDDEN", "댓글을 허용하지 않은 글이에요.");
export const notMyComment = () => new ApiError(403, "FORBIDDEN", "내가 쓴 댓글만 고칠 수 있어요.");
export const commentAudienceDenied = () => new ApiError(403, "FORBIDDEN", "블로그 주인이 댓글 쓰기를 허용한 사람만 쓸 수 있어요.");

/**
 * 댓글 쓰기 권한 (8-15, #329): the post owner's commentAudience against how the writer and the owner follow each other
 * (the same neighbour columns as canRead, the writer as viewer). The owner can always write; admins get no exception.
 */
export function canWriteComment(
  audience: CommentAudience,
  writer: string,
  post: { author_id: string } & NeighborFlags,
): boolean {
  if (writer === post.author_id) return true;
  if (audience === "public") return true;
  if (audience === "neighbor") return post.viewer_follows === 1;
  if (audience === "mutual") return post.viewer_follows === 1 && post.author_follows === 1;
  return false;
}

/**
 * A comment id from the path. Anything that cannot be an id is the same 404 as a missing comment.
 * One message for a missing comment and a comment of a post the viewer cannot read, so the answer does not tell
 * that a comment exists on someone else's private post.
 */
export function parseCommentId(value: string): string {
  if (!ID_PATTERN.test(value)) throw commentNotFound();
  return value;
}

/** Characters as SQLite length() counts them (code points), like the nickname in auth-schema.ts: an emoji is 1. */
const characters = (value: string) => [...value].length;

const CommentText = z
  .string({ error: "댓글을 글자로 보내 주세요." })
  .trim()
  .refine((value) => characters(value) >= 1, "댓글을 입력해 주세요.")
  .refine((value) => characters(value) <= COMMENT_TEXT_MAX, `댓글은 ${COMMENT_TEXT_MAX}자까지 쓸 수 있어요.`);

export const CreateCommentBody = z.strictObject({
  text: CommentText,
  parentId: z.string({ error: "답글을 달 댓글을 찾을 수 없어요." }).regex(ID_PATTERN, "답글을 달 댓글을 찾을 수 없어요.").nullish(),
});

export const EditCommentBody = z.strictObject({ text: CommentText });

/**
 * Where a reply is saved: under the first comment of the one [답글] was pressed on. Replies are one level deep,
 * so a reply to a reply goes under that reply's first comment.
 */
export function replyRoot(parent: { id: string; parent_id: string | null }): string {
  return parent.parent_id ?? parent.id;
}

/**
 * Who gets a 'comment' notification (8-9 알림) for a new comment: the post's writer, and for a reply also the writer
 * of the comment [답글] was pressed on. Never the commenter themself, and nobody twice.
 */
export function commentNotifyTargets(me: string, postOwner: string, parentWriter: string | null): string[] {
  return [...new Set([postOwner, parentWriter])].filter((id): id is string => id !== null && id !== me);
}

/**
 * The comment [답글] was pressed on, with its writer's neighbour columns toward the post's writer (#322):
 * `viewer_follows` = the writer added the post's writer, `author_follows` = the post's writer added them back.
 */
export interface ParentRow extends NeighborFlags {
  id: string;
  parent_id: string | null;
  user_id: string;
}

/**
 * The answered comment's writer gets the reply notification only while they can still read the post (#322): a post
 * made private, or a neighbour post after they removed the neighbour, would open as 404. Null when nobody is told.
 */
export function replyNotifyWriter(parent: ParentRow, post: { author_id: string; visibility: PostVisibility }): string | null {
  return canRead({ ...post, viewer_follows: parent.viewer_follows, author_follows: parent.author_follows }, parent.user_id, false)
    ? parent.user_id
    : null;
}

/** The person looking at the comments. `isAdmin` comes from the users table, read once per request. */
export interface Viewer {
  id: string | null;
  isAdmin: boolean;
}

/** Only the writer edits; a deleted comment cannot be edited. */
export function canEditComment(comment: { user_id: string; deleted_at: string | null }, viewer: string | null): boolean {
  return comment.deleted_at === null && viewer !== null && viewer === comment.user_id;
}

/** The writer, the post's owner or an admin deletes (명세 (2)-필수2 "작성자·관리자 권한 구분"). */
export function canDeleteComment(comment: { user_id: string; deleted_at: string | null }, postOwner: string, viewer: Viewer): boolean {
  if (comment.deleted_at !== null || viewer.id === null) return false;
  return viewer.id === comment.user_id || viewer.id === postOwner || viewer.isAdmin;
}

/** A comments row joined with its writer's nickname. */
export interface CommentRow {
  id: string;
  post_id: string;
  user_id: string;
  parent_id: string | null;
  text: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  nickname: string | null;
  /** comment_likes count and whether the viewer liked it (1/0), from LIKE_COLUMNS (#261). */
  like_count: number;
  liked: number;
}

/** The answer for one row. A deleted one keeps its place but not its writer or text (the text stays in the table for 8-13). */
export function toComment(row: CommentRow, postOwner: string, viewer: Viewer): Comment {
  const deleted = row.deleted_at !== null;
  return {
    id: row.id,
    postId: row.post_id,
    parentId: row.parent_id,
    author: deleted ? null : { id: row.user_id, nickname: row.nickname },
    text: deleted ? "" : row.text,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted,
    canEdit: canEditComment(row, viewer.id),
    canDelete: canDeleteComment(row, postOwner, viewer),
    likeCount: deleted ? 0 : row.like_count,
    liked: !deleted && row.liked === 1,
  };
}

/**
 * One page of the list. `tops` are the first comments fetched one past the page (oldest first; that extra row only
 * tells whether there is a next page), `replies` the live replies of the page's first comments (oldest first).
 * A deleted first comment is kept only while it has a reply to show; the SQL already asks for that, and checking it
 * again here keeps a reply deleted between the two queries from leaving an empty "삭제된 댓글" behind.
 */
export function toCommentPage(
  tops: CommentRow[],
  replies: CommentRow[],
  postOwner: string,
  viewer: Viewer,
): { items: CommentThread[]; nextCursor: string | null } {
  const page = tops.slice(0, COMMENT_PAGE_SIZE);
  const byParent = new Map<string, Comment[]>();
  for (const reply of replies) {
    const list = byParent.get(reply.parent_id ?? "") ?? [];
    list.push(toComment(reply, postOwner, viewer));
    byParent.set(reply.parent_id ?? "", list);
  }
  const items = page
    .map((top) => ({ ...toComment(top, postOwner, viewer), replies: byParent.get(top.id) ?? [] }))
    .filter((thread) => !thread.deleted || thread.replies.length > 0);
  const last = page.at(-1);
  const nextCursor = tops.length > COMMENT_PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null;
  return { items, nextCursor };
}

/** 댓글 모음 (#263, 8-5): rows per page. */
export const MY_COMMENTS_PAGE_SIZE = 20;

/** A comment on one of my posts, with its writer's nickname and the post's title. */
export interface MyCommentRow {
  id: string;
  post_id: string;
  user_id: string;
  text: string;
  created_at: string;
  nickname: string | null;
  post_title: string;
}

/** Rows newest first, fetched one past the page (that extra row only tells whether there is a next page). */
export function toMyComments(rows: MyCommentRow[]): { items: MyPostComment[]; nextCursor: string | null } {
  const page = rows.slice(0, MY_COMMENTS_PAGE_SIZE);
  const items = page.map((row) => ({
    id: row.id,
    postId: row.post_id,
    postTitle: row.post_title,
    userId: row.user_id,
    nickname: row.nickname,
    text: row.text,
    at: row.created_at,
  }));
  const last = page.at(-1);
  const nextCursor = rows.length > MY_COMMENTS_PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null;
  return { items, nextCursor };
}
