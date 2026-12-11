// 방명록 inputs and answers (button_action.md 8-13). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { CommentAudience } from "@api/blog-settings";
import type { GuestbookEntry, ManageGuestbookEntry } from "@api/guestbook";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";

export const GUESTBOOK_PAGE_SIZE = 20;
export const GUESTBOOK_TEXT_MAX = 1000;
export const GUESTBOOK_IDS_MAX = 100;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const characters = (value: string) => [...value].length;

export const guestbookNotFound = () => new ApiError(404, "NOT_FOUND", "방명록 글을 찾을 수 없습니다.");
export const guestbookClosed = () => new ApiError(403, "FORBIDDEN", "블로그 주인이 방명록 쓰기를 허용한 사람만 쓸 수 있어요.");

/**
 * 방명록 쓰기 권한 (8-13 방명록 허용·작성 권한, 8-15 안부글 쓰기): the owner's guestbookAudience. The owner can always
 * write; viewerFollows = the writer added the owner, ownerFollows = the owner added the writer.
 */
export function canWriteGuestbook(
  audience: CommentAudience,
  writer: string,
  blogId: string,
  flags: { viewerFollows: boolean; ownerFollows: boolean },
): boolean {
  if (writer === blogId) return true;
  if (audience === "public") return true;
  if (audience === "neighbor") return flags.viewerFollows;
  if (audience === "mutual") return flags.viewerFollows && flags.ownerFollows;
  return false;
}

export const GuestbookBody = z.strictObject({
  text: z
    .string({ error: "방명록을 글자로 보내 주세요." })
    .trim()
    .refine((value) => characters(value) >= 1, "방명록을 입력해 주세요.")
    .refine((value) => characters(value) <= GUESTBOOK_TEXT_MAX, `방명록은 ${GUESTBOOK_TEXT_MAX}자까지 쓸 수 있어요.`),
});

export const ManageGuestbookIds = z.strictObject({
  ids: z
    .array(z.string().regex(ID_PATTERN, "방명록 id가 올바르지 않습니다."), { error: "고를 방명록을 보내 주세요." })
    .min(1, "고를 방명록을 보내 주세요.")
    .max(GUESTBOOK_IDS_MAX, `한 번에 ${GUESTBOOK_IDS_MAX}개까지 고를 수 있어요.`)
    .transform((ids) => [...new Set(ids)]),
});

/** A guestbook entry id from the path; anything else is the same 404 as a missing entry. */
export function parseGuestbookId(value: string): string {
  if (!ID_PATTERN.test(value)) throw guestbookNotFound();
  return value;
}

/** ?trash=1 / ?q= of the 방명록 관리 list. q is trimmed and cut to 100 characters; empty means none. */
export function parseManageQuery(query: Record<string, unknown>): { trash: boolean; q: string | null } {
  const trash = query.trash === "1" || query.trash === "true";
  const q = typeof query.q === "string" ? [...query.q.trim()].slice(0, 100).join("") : "";
  return { trash, q: q || null };
}

export interface GuestbookRow {
  id: string;
  blog_id: string;
  user_id: string;
  nickname: string | null;
  login_id: string | null;
  text: string;
  created_at: string;
  deleted_at: string | null;
}

const writer = (row: GuestbookRow) => ({ id: row.user_id, nickname: row.nickname, loginId: row.login_id });

export function toGuestbookEntry(row: GuestbookRow, viewer: string | null): GuestbookEntry {
  return { id: row.id, writer: writer(row), text: row.text, createdAt: row.created_at, canDelete: viewer !== null && (viewer === row.user_id || viewer === row.blog_id) };
}

export function toManageEntry(row: GuestbookRow): ManageGuestbookEntry {
  return { id: row.id, writer: writer(row), text: row.text, createdAt: row.created_at, deletedAt: row.deleted_at };
}

/** Rows newest first, fetched one past the page (that extra row only tells whether there is a next page). */
export function toPage<T>(rows: GuestbookRow[], map: (row: GuestbookRow) => T): { items: T[]; nextCursor: string | null } {
  const page = rows.slice(0, GUESTBOOK_PAGE_SIZE);
  const last = page.at(-1);
  const nextCursor = rows.length > GUESTBOOK_PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null;
  return { items: page.map(map), nextCursor };
}
