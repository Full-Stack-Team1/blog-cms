// Inputs and paging of the 알림 API (button_action.md 8-9, 8-10). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { NotificationItem, NotificationKind } from "@api/notifications";
import { encodeCursor } from "../http/cursor";

/** Notifications per page. */
export const PAGE_SIZE = 20;
/**
 * Ids one read request may mark. They go to D1 as one JSON value (json_each), not one bound value each,
 * so this is not tied to D1's 100 bound values per query.
 */
export const READ_IDS_MAX = 100;
/** Ids are made by the server (crypto.randomUUID); this only rejects absurd values. */
const ID_MAX = 64;

export const ReadBody = z.strictObject({
  ids: z
    .array(z.string().min(1, "알림 id가 비어 있습니다.").max(ID_MAX, "알림 id가 올바르지 않습니다."))
    .min(1, "읽음으로 바꿀 알림을 하나 이상 보내 주세요. 전부 바꾸려면 ids를 빼 주세요.")
    .max(READ_IDS_MAX, `알림은 한 번에 ${READ_IDS_MAX}개까지 읽음으로 바꿀 수 있습니다.`)
    .optional(),
});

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
