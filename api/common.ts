// Shared API shapes for the front and the backend (공동작업규칙 1절: types only — no running code, no secret values).
// Every API answers with one of these bodies (button_action.md 0절 "응답 형식"); area files such as /api/posts.ts
// describe each area's `data`.

/** `code` of a failed answer. The screen shows `error` (Korean sentence) as it is; `code` is for code to branch on. */
export type ErrorCode =
  | "VALIDATION_FAILED" // 400 input failed validation
  | "INVALID_JSON" // 400 body is not JSON
  | "UNAUTHORIZED" // 401 not signed in
  | "FORBIDDEN" // 403 not allowed
  | "BANNED" // 403 차단된 회원 (#477): { reason, days, until } 함께
  | "SUSPENDED" // 403 활동정지 회원이 글·댓글·방명록을 쓰려 함 (#477): { reason, days, until } 함께
  | "CROSS_ORIGIN" // 403 request from another site
  | "NOT_FOUND" // 404 missing (also someone else's private post)
  | "CONFLICT" // 409 stale revision, or the same Idempotency-Key with another body
  | "PAYLOAD_TOO_LARGE" // 413 body too large
  | "PRECONDITION_REQUIRED" // 428 Idempotency-Key or If-Match header missing
  | "TOO_MANY_REQUESTS" // 429 too many requests
  | "INTERNAL"; // 500 server error

/** Success: `revision` for things that block concurrent edits, `nextCursor` for lists (null on the last page). */
export interface ApiOk<T> {
  data: T;
  revision?: number;
  nextCursor?: string | null;
}

/** One wrong input field of a VALIDATION_FAILED answer. */
export interface ApiFieldError {
  path: string;
  message: string;
}

/** Failure: `latestRevision` comes with a stale-revision CONFLICT, `fields` with VALIDATION_FAILED. */
export interface ApiFail {
  error: string;
  code: ErrorCode;
  latestRevision?: number;
  fields?: ApiFieldError[];
}

export type ApiResponse<T> = ApiOk<T> | ApiFail;
