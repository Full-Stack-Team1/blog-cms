// 글·임시저장 (button_action.md 0-1 본문 형식, 1-1·1-2·1-4 임시저장). Types only.
// 본문은 TipTap 문서 JSON이다(과제 명세 (1)-필수2, 공동작업규칙 1절에서 TipTap으로 결정).

/** A TipTap mark on text (bold, link, textStyle, ...). The server accepts only the marks in button_action.md 0-1. */
export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

/** A TipTap node. Block nodes have `content`; a text node has `text` and `marks`. */
export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDoc {
  type: "doc";
  content: TipTapNode[];
}

/** POST /api/posts/drafts and PUT /api/posts/drafts/:id body. */
export interface PostDocumentBody {
  title: string;
  doc: TipTapDoc;
}

/** POST /api/posts/drafts (201, revision 1) and PUT /api/posts/drafts/:id (revision + 1) → data. */
export interface DraftSaved {
  id: string;
  /** When it was saved (ISO 8601 UTC); the screen shows it as "자동저장 오후 HH:MM". */
  savedAt: string;
}

/** ?sort= of GET /api/posts/drafts. latest (default): newest save first. */
export type DraftSort = "latest" | "oldest";

/** One row of GET /api/posts/drafts?sort=&cursor= → data (array; nextCursor comes with it). */
export interface DraftListItem {
  id: string;
  title: string;
  savedAt: string;
}

/** GET /api/posts/drafts/count → data. */
export interface DraftCount {
  count: number;
}

/** ?sort= of GET /api/tags and GET /api/blogs/:userId/tags. popular (default): most posts first. */
export type TagSort = "popular" | "name";

/** One row of GET /api/tags and GET /api/blogs/:userId/tags → data (array, at most 100). */
export interface TagCount {
  tag: string;
  /** Published, not deleted posts with this tag (public ones only on someone else's blog). */
  count: number;
}

/** GET /api/posts/drafts/:id → data (revision comes with it, for the next If-Match). */
export interface Draft {
  id: string;
  title: string;
  doc: TipTapDoc;
  savedAt: string;
}
