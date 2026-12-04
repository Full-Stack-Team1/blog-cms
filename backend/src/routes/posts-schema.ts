// Inputs and paging of the 임시저장 API (button_action.md 1-4). No Workers imports, so it is unit-tested.
import type { DraftListItem, DraftSort } from "@api/posts";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";

/** Drafts per page of the 임시저장 목록. */
export const DRAFT_PAGE_SIZE = 20;

/** ?sort=: latest (default, newest save first) or oldest (과제 명세 (1)-필수1 "정렬"). */
export function parseDraftSort(value: unknown): DraftSort {
  if (value === undefined || value === "latest") return "latest";
  if (value === "oldest") return "oldest";
  throw new ApiError(400, "VALIDATION_FAILED", "정렬(sort)은 latest 또는 oldest로 보내 주세요.");
}

/** A post id in the address. Anything else cannot be a post, so it is answered like a missing one. */
export function parsePostId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw draftNotFound();
  return value;
}

export const draftNotFound = () => new ApiError(404, "NOT_FOUND", "임시저장 글을 찾을 수 없습니다.");

export interface DraftRow {
  id: string;
  title: string;
  updated_at: string;
}

/** Rows are fetched one past the page; that extra row only tells whether there is a next page. */
export function toDraftPage(rows: DraftRow[]): { items: DraftListItem[]; nextCursor: string | null } {
  const page = rows.slice(0, DRAFT_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map((row) => ({ id: row.id, title: row.title, savedAt: row.updated_at })),
    nextCursor: rows.length > DRAFT_PAGE_SIZE && last ? encodeCursor({ at: last.updated_at, id: last.id }) : null,
  };
}
