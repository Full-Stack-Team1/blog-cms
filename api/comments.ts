// 댓글·답글 (명세 (2)-필수2, button_action.md 8-3, #140). Types only.
// Replies are one level deep: a reply to a reply is saved under the first comment it belongs to.

/** Who wrote a comment. `nickname` is null for an account without one (or a deleted account). */
export interface CommentAuthor {
  id: string;
  nickname: string | null;
}

/**
 * One comment or reply. A deleted comment that still has replies stays in the list as "삭제된 댓글이에요." with
 * `deleted: true`, `author: null` and `text: ""`; other deleted comments are left out.
 * `canEdit` (the writer) and `canDelete` (the writer, the post's owner or an admin) are for the person viewing.
 */
export interface Comment {
  id: string;
  postId: string;
  /** The first comment this reply hangs under; null for a first comment. */
  parentId: string | null;
  author: CommentAuthor | null;
  text: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /** ♡ count of this comment (#261); 0 on a deleted one. */
  likeCount: number;
  /** Whether the person viewing liked it; false when signed out or deleted. */
  liked: boolean;
}

/** A first comment with its replies, both oldest first. */
export interface CommentThread extends Comment {
  replies: Comment[];
}

/**
 * GET /api/posts/:id/comments?cursor= → `data: CommentThread[]`, 50 first comments per page, `nextCursor` for the next.
 * POST /api/posts/:id/comments body (needs Idempotency-Key) → 201 `data: Comment`.
 * `text` is trimmed, 1–3000자. `parentId` is the comment the [답글] was pressed on (a first comment or a reply).
 */
export interface CreateCommentBody {
  text: string;
  parentId?: string | null;
}

/** PATCH /api/comments/:id body (the writer only, needs Idempotency-Key) → 200 `data: Comment`. No If-Match: the last save stays. */
export interface EditCommentBody {
  text: string;
}

/**
 * POST /api/comments/:id/like and DELETE /api/comments/:id/like (#261, Idempotency-Key needed, no body) → data.
 * Liking twice or taking back a like that is not there answers 200 with the state as it is.
 */
export interface CommentLikeState {
  liked: boolean;
  likeCount: number;
}

/**
 * GET /api/me/comments?cursor= (#263, 8-5 댓글 모음) → `data: MyPostComment[]`, 20 per page newest first, `nextCursor`.
 * Comments and replies others left on my published posts (any visibility, not in the trash); mine and deleted ones are left out.
 */
export interface MyPostComment {
  id: string;
  postId: string;
  postTitle: string;
  /** Who wrote it; `nickname` is null for an account without one. */
  userId: string;
  nickname: string | null;
  /** The whole comment; the screen shortens it. */
  text: string;
  /** When it was written (ISO 8601 UTC). */
  at: string;
}
