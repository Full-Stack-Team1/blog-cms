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

/**
 * GET /api/manage/comments?trash=&view=&q=&page= (#266, 8-13 댓글 관리 · 휴지통) → `data: ManageCommentPage`.
 * Comments, replies and 문장 의견 (view=opinion shows only those) on my published posts (not in the trash, any visibility), mine included; newest first, 20 per page.
 * `trash=true` lists what I deleted (deleted_by = me) instead; a comment its writer or an admin deleted is not there.
 */
export interface ManageComment {
  id: string;
  postId: string;
  postTitle: string;
  /** The first comment this reply hangs under; null for a first comment. */
  parentId: string | null;
  userId: string;
  /** null for an account without one. */
  nickname: string | null;
  text: string;
  /** When it was written (ISO 8601 UTC). */
  at: string;
  /** When it went to the trash; null outside the trash. */
  deletedAt: string | null;
  /** On a first comment: its live replies plus the ones in my trash (영구 삭제 takes them too). 0 on a reply. */
  replyCount: number;
  /** 문장 의견(#610)이면 그 문장(답글이면 첫 의견의 문장); null for a comment. Opinions are listed, trashed and restored with the comments (#622). */
  quote: string | null;
}

export interface ManageCommentPage {
  items: ManageComment[];
  /** Rows that pass the filters, all pages together. */
  total: number;
  page: number;
  pageSize: number;
}

/**
 * POST /api/manage/comments/trash · POST /api/manage/comments/restore · DELETE /api/manage/comments body
 * (Idempotency-Key needed) → 200 `data: null`. 1–100 ids; if any is not one it can change, nothing changes (404).
 * DELETE (영구 삭제) takes a first comment's replies and the likes too, and is 409 while a report on any of them is pending.
 */
export interface ManageCommentIdsBody {
  ids: string[];
}

/** One of the four spam filter lists (8-13 스팸필터 4칸: IP · 사이트 · 본문 · 이름, #329 ②). */
export type SpamField = "ip" | "site" | "body" | "name";

/**
 * GET /api/blog/spam-filters → `data: SpamFilters` (empty lists when never saved). PUT /api/blog/spam-filters with the
 * same shape (Idempotency-Key needed; all four lists, replaced whole) → 200 `data: SpamFilters` as saved.
 * Up to 100 per list, trimmed, no empty or repeated value (case ignored). Length: ip 45, site 200, body 50, name 30 (a login id is up to 30).
 * 8-15 "차단할 단어" is `body` and "차단할 사용자" is `name`.
 */
export interface SpamFilters {
  /** The writer's connection IP equals one (never stored). */
  ip: string[];
  /** The comment contains the address; http://, https:// and www. are ignored on both sides. */
  site: string[];
  /** The comment contains the word. */
  body: string[];
  /** The writer's nickname or login id equals one. */
  name: string[];
}

/** A comment the spam filters sent to my trash: the 댓글 관리 row plus which filters caught it. */
export interface BlockedComment extends ManageComment {
  spam: SpamField[];
}

/**
 * GET /api/blog/blocked?page= (8-15 차단된 글목록) → `data: BlockedCommentPage`, 20 per page, newest first. Comments on my
 * posts that the filters sent to my trash and that are still there (a restore takes one off this list).
 */
export interface BlockedCommentPage {
  items: BlockedComment[];
  total: number;
  page: number;
  pageSize: number;
}
