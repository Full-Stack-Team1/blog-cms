// Inputs and paging of the 이웃 API (button_action.md 8-7, 8-15). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { NeighborDirection, NeighborItem } from "@api/neighbors";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";

/** Neighbors per page. */
export const PAGE_SIZE = 50;
/** Group name length shown on the 새그룹 screen (the table checks the same number). */
export const GROUP_NAME_MAX = 20;
/** Groups one user may make. */
export const GROUPS_MAX = 50;
/** Requests shown on the 서로이웃 신청 page. */
export const REQUESTS_MAX = 100;

export function parseDirection(value: unknown): NeighborDirection {
  if (value === undefined || value === "out") return "out";
  if (value === "in") return "in";
  throw new ApiError(400, "VALIDATION_FAILED", "direction은 out 또는 in으로 보내 주세요.");
}

/** Searching by blog name or nickname needs the users table (박세웅), so q is refused until then rather than ignored. */
export function refuseUntilUsers(query: Record<string, unknown>) {
  if (query.q !== undefined || (query.sort !== undefined && query.sort !== "added")) {
    throw new ApiError(400, "VALIDATION_FAILED", "이름 검색·이름순 정렬은 사용자 정보가 연결된 뒤 지원합니다.");
  }
}

/** A user id in the address: not empty, not absurdly long. */
export function parseUserId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new ApiError(400, "VALIDATION_FAILED", "사용자 id가 올바르지 않습니다.");
  return value;
}

export const GroupBody = z.strictObject({
  name: z
    .string({ error: "그룹 이름을 글자로 보내 주세요." })
    .trim()
    .min(1, "그룹 이름을 입력해 주세요.")
    .max(GROUP_NAME_MAX, `그룹 이름은 ${GROUP_NAME_MAX}자까지 쓸 수 있습니다.`),
});

/** A group id in the address or body (ids are UUIDs; checked loosely, the lookup decides). */
export function parseGroupId(value: string): string {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(value)) throw new ApiError(400, "VALIDATION_FAILED", "그룹 id가 올바르지 않습니다.");
  return value;
}

/** ⋮ 그룹 이동: null takes the neighbor out of any group. */
export const GroupMoveBody = z.strictObject({
  groupId: z
    .string({ error: "그룹 id를 글자로 보내 주세요. 그룹에서 빼려면 null을 보내 주세요." })
    .regex(/^[A-Za-z0-9-]{1,64}$/, "그룹 id가 올바르지 않습니다.")
    .nullable(),
});

export interface NeighborRow {
  other_id: string;
  created_at: string;
  group_id: string | null;
  mutual: number;
}

/** Rows are fetched one past the page; that extra row only tells whether there is a next page. */
export function toPage(rows: NeighborRow[]): { items: NeighborItem[]; nextCursor: string | null } {
  const page = rows.slice(0, PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map((row) => ({ userId: row.other_id, mutual: row.mutual === 1, addedAt: row.created_at, groupId: row.group_id })),
    nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.other_id }) : null,
  };
}
