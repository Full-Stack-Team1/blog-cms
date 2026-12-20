// 문장 의견과 토론 (문단 하이라이트, #610, button_action.md 8-20). Types only.
// An opinion hangs on one sentence of a post; replies are one level deep, like comments.
import type { CommentAuthor } from "./comments";

/**
 * Where an opinion hangs: the chosen words and up to 40 characters on each side, all inside one paragraph. No character
 * positions, so the sentence is found again after the post is edited; the sides tell equal sentences apart.
 */
export interface OpinionAnchor {
  quote: string;
  before: string;
  after: string;
}

/** A deleted opinion that still has replies stays with `deleted: true`, `author: null` and `text: ""`. */
export interface Opinion {
  id: string;
  author: CommentAuthor | null;
  text: string;
  createdAt: string;
  deleted: boolean;
  /** The writer, the post's owner or an admin. */
  canDelete: boolean;
  /** Signed in and not mine: POST /api/reports with targetType "opinion" (#622). */
  canReport: boolean;
}

export interface OpinionThread extends Opinion {
  anchor: OpinionAnchor;
  replies: Opinion[];
}

/**
 * GET /api/posts/:postId/opinions?cursor= → data, 50 threads a page, oldest first, and nextCursor. Anyone who can read the post.
 * `canWrite`: signed in, comments allowed on the post, and inside the owner's 댓글 쓰기 권한.
 */
export interface OpinionPage {
  threads: OpinionThread[];
  canWrite: boolean;
}

/**
 * POST /api/posts/:postId/opinions (Idempotency-Key) → 201 data: Opinion. Either a new opinion on a sentence (anchor) or a
 * reply (parentId), never both. text 1–1000자, quote 1–500자 and must be in the post.
 * DELETE /api/opinions/:id (Idempotency-Key) → 200 data: null.
 */
export interface CreateOpinionBody {
  text: string;
  anchor?: OpinionAnchor;
  parentId?: string;
}
