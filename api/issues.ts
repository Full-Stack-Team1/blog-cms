// blog's issue: 운영자가 올리는 블로그 소식 게시판 (#433, button_action.md 8-18·10-7). Types only.
// GET    /api/issues?page=                       → IssuePage (누구나, 고정 글 먼저 그다음 새 글부터 10개씩)
// GET    /api/issues/:id                         → IssueDetail (누구나)
// POST   /api/issues/:id/comments  { body }      → IssueComment (201, 로그인, 댓글을 허용한 글만: 아니면 403)
// DELETE /api/issues/:id/comments/:commentId     → { id } (쓴 사람이나 운영자)
// GET    /api/admin/issues?page=                 → IssuePage (관리자, 20개씩)
// POST   /api/admin/issues   IssueBody           → IssueDetail (201)
// PATCH  /api/admin/issues/:id IssueBody         → IssueDetail
// DELETE /api/admin/issues/:id                   → { id }

export interface IssueSummary {
  id: string;
  title: string;
  commentsAllowed: boolean;
  /** 위에 고정(#434). */
  pinned: boolean;
  /** 지워지지 않은 댓글 수. */
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IssuePage {
  items: IssueSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface IssueComment {
  id: string;
  authorId: string;
  /** 닉네임, 없으면 아이디. 둘 다 없으면 null. */
  authorName: string | null;
  body: string;
  createdAt: string;
  /** 보는 사람이 쓴 댓글이면 true. */
  mine: boolean;
}

export interface IssueDetail {
  id: string;
  title: string;
  /** 줄바꿈 그대로의 글자(HTML 아님). */
  body: string;
  commentsAllowed: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  comments: IssueComment[];
}

export interface IssueBody {
  /** 1–100자 */
  title: string;
  /** 1–20000자 */
  body: string;
  commentsAllowed: boolean;
  /** 위에 고정(#434). 빼면 false */
  pinned?: boolean;
}

export interface IssueCommentBody {
  /** 1–1000자 */
  body: string;
}
