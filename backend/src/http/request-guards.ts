// Header rules for write requests, kept free of Workers imports so they can be unit-tested.
// Idempotency-Key: the same write sent twice is saved once (button_action.md 0절 "쓰기 중복 방지").
// If-Match: the revision the client last saw; a newer one in the DB means someone else saved first (0절 "동시 수정").
import { ApiError } from "./errors";

/** Keys come from the browser (crypto.randomUUID() is 36 characters); the table allows 8–80. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;
/** How long a first answer is replayed for the same key. */
export const IDEMPOTENCY_TTL_HOURS = 24;

export function parseIdempotencyKey(header: string | undefined): string {
  const key = header?.trim();
  if (!key) throw new ApiError(428, "PRECONDITION_REQUIRED", "Idempotency-Key 헤더가 필요합니다.");
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new ApiError(400, "VALIDATION_FAILED", "Idempotency-Key는 영문·숫자·-·_ 8~80자로 보내 주세요.");
  }
  return key;
}

/** If-Match carries the revision number. Quotes and a weak prefix (W/"3") are accepted, as browsers and proxies may add them. */
export function parseIfMatch(header: string | undefined): number {
  const raw = header?.trim();
  if (!raw) throw new ApiError(428, "PRECONDITION_REQUIRED", "If-Match 헤더(revision)가 필요합니다.");
  const value = raw.replace(/^W\//, "").replace(/^"(.*)"$/, "$1");
  if (!/^[1-9]\d{0,9}$/.test(value)) throw new ApiError(400, "VALIDATION_FAILED", "If-Match는 1 이상의 revision 숫자로 보내 주세요.");
  return Number(value);
}

/** 409 for a stale If-Match, with the revision the client must reload. */
export function revisionConflict(latestRevision: number): ApiError {
  return new ApiError(409, "CONFLICT", "다른 곳에서 먼저 수정했어요. 최신 내용을 불러온 뒤 다시 저장해 주세요.", { latestRevision });
}

/** Fingerprint of a write: the same key must come with the same method, path and body. */
export async function requestHash(method: string, path: string, body: unknown): Promise<string> {
  const text = `${method.toUpperCase()} ${path}\n${JSON.stringify(body ?? null)}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
