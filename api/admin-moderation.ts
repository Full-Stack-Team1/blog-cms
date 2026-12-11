// 운영자 댓글 관리·금칙어 (#436, button_action.md 10-10·10-11). Types only.
// GET  /api/admin/comments?kind=comment|guestbook&state=live|deleted&q=&page= → AdminCommentPage (관리자, 20개씩)
// POST /api/admin/comments/:kind/:id/delete  → { ok: true } (운영자 삭제)
// POST /api/admin/comments/:kind/:id/restore → { ok: true }
// GET  /api/admin/banned-words               → BannedWords
// PUT  /api/admin/banned-words { words }     → BannedWords (목록 통째로, 최대 200개·1~30자)

export type AdminCommentKind = "comment" | "guestbook";

export interface AdminCommentItem {
  id: string;
  kind: AdminCommentKind;
  text: string;
  createdAt: string;
  authorId: string;
  authorName: string | null;
  /** 댓글: 글 id·제목, 방명록: 블로그 주인 id·이름 */
  targetId: string;
  targetName: string | null;
  deletedAt: string | null;
  deletedByName: string | null;
}

export interface AdminCommentPage {
  items: AdminCommentItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BannedWords {
  words: string[];
}
