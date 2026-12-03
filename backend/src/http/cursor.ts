// "Where the next page starts" for list APIs: the last row's time and id (ties on time are broken by id).
// base64url (no + / =), so the value can go into ?cursor= as it is, without the front having to encode it.
import { ApiError } from "./errors";

export interface Cursor {
  at: string;
  id: string;
}

const toBase64Url = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function fromBase64Url(value: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("not base64url");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
}

export function encodeCursor(cursor: Cursor): string {
  return toBase64Url(JSON.stringify([cursor.at, cursor.id]));
}

/** null for the first page; 400 for anything that is not a cursor this server made. */
export function decodeCursor(text: string | undefined): Cursor | null {
  if (text === undefined || text === "") return null;
  try {
    const value: unknown = JSON.parse(fromBase64Url(text));
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === "string" && typeof value[1] === "string") {
      return { at: value[0], id: value[1] };
    }
  } catch {
    // fall through to the error below
  }
  throw new ApiError(400, "VALIDATION_FAILED", "다음 페이지 위치(cursor)가 올바르지 않습니다.");
}

/** The ?cursor= query value: Express may give a string, an array (?cursor=a&cursor=b) or nothing. */
export function cursorParam(value: unknown): Cursor | null {
  if (value === undefined) return null;
  if (typeof value !== "string") throw new ApiError(400, "VALIDATION_FAILED", "다음 페이지 위치(cursor)가 올바르지 않습니다.");
  return decodeCursor(value);
}
