// Inputs and paging of the 알림 API (button_action.md 8-9, 8-10). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { NotificationItem, NotificationKind } from "@api/notifications";
import { ApiError } from "../http/errors";

/** Notifications per page. */
export const PAGE_SIZE = 20;
/** Ids one read request may mark. */
export const READ_IDS_MAX = 100;

export const ReadBody = z.strictObject({
  ids: z.array(z.string().min(1).max(64)).min(1).max(READ_IDS_MAX).optional(),
});

/** Where the next page starts: the last item's time and id (ties on time are broken by id). */
export interface Cursor {
  at: string;
  id: string;
}

export function encodeCursor(cursor: Cursor): string {
  return btoa(JSON.stringify([cursor.at, cursor.id])).replace(/=+$/, "");
}

export function decodeCursor(text: string | undefined): Cursor | null {
  if (!text) return null;
  try {
    const value: unknown = JSON.parse(atob(text));
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === "string" && typeof value[1] === "string") {
      return { at: value[0], id: value[1] };
    }
  } catch {
    // fall through to the error below
  }
  throw new ApiError(400, "VALIDATION_FAILED", "다음 페이지 위치(cursor)가 올바르지 않습니다.");
}

export interface NotificationRow {
  id: string;
  kind: NotificationKind;
  actor_id: string;
  post_id: string | null;
  created_at: string;
  read: number;
}

export const toItem = (row: NotificationRow): NotificationItem => ({
  id: row.id,
  kind: row.kind,
  actorId: row.actor_id,
  postId: row.post_id,
  at: row.created_at,
  read: row.read === 1,
});

/** Rows are fetched one past the page; that extra row only tells whether there is a next page. */
export function toPage(rows: NotificationRow[]): { items: NotificationItem[]; nextCursor: string | null } {
  const page = rows.slice(0, PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map(toItem),
    nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null,
  };
}
