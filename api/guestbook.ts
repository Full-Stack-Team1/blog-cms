// 방명록 (공동작업규칙 4절 최성원, button_action.md 8-13). Types only.

/** Who wrote an entry. nickname is null for an account without one yet. */
export interface GuestbookWriter {
  id: string;
  nickname: string | null;
  loginId: string | null;
}

/** One entry of GET /api/blogs/:userId/guestbook (newest first, 20 a page, nextCursor). */
export interface GuestbookEntry {
  id: string;
  writer: GuestbookWriter;
  text: string;
  createdAt: string;
  /** The viewer may delete it: they wrote it, or it is their blog. */
  canDelete: boolean;
}

/** POST /api/blogs/:userId/guestbook (signed in, Idempotency-Key) body; 1~1000 characters after trimming. → GuestbookEntry */
export interface GuestbookBody {
  text: string;
}

/** DELETE /api/blogs/:userId/guestbook/:id (writer or blog owner, Idempotency-Key) → { deleted: true }. It goes to the owner's 방명록 휴지통. */
export interface GuestbookDeleted {
  deleted: true;
}

/**
 * GET /api/manage/guestbook?trash=1&q=&cursor= (signed in): entries of my blog, newest first, 20 a page.
 * trash=1 is the 방명록 휴지통. q finds text (case ignored).
 */
export interface ManageGuestbookEntry extends Omit<GuestbookEntry, "canDelete"> {
  deletedAt: string | null;
}

/**
 * POST /api/manage/guestbook/trash, POST /api/manage/guestbook/restore, DELETE /api/manage/guestbook (영구 삭제, trashed only):
 * body { ids } (1~100, Idempotency-Key) → { changed } (how many rows changed; ids not mine or not in that state are skipped).
 */
export interface ManageGuestbookIds {
  ids: string[];
}
export interface ManageGuestbookChanged {
  changed: number;
}
