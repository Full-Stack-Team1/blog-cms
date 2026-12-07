// 로그인 상태 = JWT in an HttpOnly cookie (명세 (2)-필수1, button_action.md 0절 "로그인").
// Signed with HMAC-SHA256 through Web Crypto, so no library is needed. No Workers imports, so it is unit-tested;
// the login middleware (auth-session.ts) and the routes pass in the secret.
import type { UserRole } from "@api/users";

export const SESSION_COOKIE = "session";
/** No refresh token: after 7 days the user signs in again (#78). */
export const SESSION_DAYS = 7;
export const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;
/** A shorter key could be guessed; refuse to run with one rather than sign weakly. */
export const SECRET_MIN_LENGTH = 32;

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const HEADER = { alg: "HS256", typ: "JWT" };

export interface SessionUser {
  userId: string;
  role: UserRole;
}

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  let bytes: Uint8Array;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
  // The last character carries spare bits, so several spellings decode to the same bytes. Only the one spelling we
  // would write is accepted; otherwise a changed token would still pass.
  return base64url(bytes) === text ? bytes : null;
}

function hmacKey(secret: string): Promise<CryptoKey> {
  if (secret.length < SECRET_MIN_LENGTH) throw new Error(`JWT_SECRET must be at least ${SECRET_MIN_LENGTH} characters`);
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** A token for this user that ends SESSION_SECONDS after `now` (seconds since 1970). */
export async function signSession(user: SessionUser, secret: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const payload = { sub: user.userId, role: user.role, iat: now, exp: now + SESSION_SECONDS };
  const head = `${base64url(encoder.encode(JSON.stringify(HEADER)))}.${base64url(encoder.encode(JSON.stringify(payload)))}`;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(head));
  return `${head}.${base64url(new Uint8Array(signature))}`;
}

/** The user in a token, or null when anything is off: shape, algorithm, signature, expiry, id or role. */
export async function verifySession(token: string, secret: string, now = Math.floor(Date.now() / 1000)): Promise<SessionUser | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts as [string, string, string];
  const signature = fromBase64url(sig);
  if (!signature) return null;
  // verify() compares in constant time, so the answer time does not leak how much of a forged signature was right.
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), signature, encoder.encode(`${head}.${body}`));
  if (!valid) return null;

  const header = parseJson(head);
  const payload = parseJson(body);
  if (!header || header.alg !== HEADER.alg || !payload) return null;
  const { sub, role, exp } = payload;
  if (typeof sub !== "string" || !USER_ID_PATTERN.test(sub)) return null;
  if (role !== "user" && role !== "admin") return null;
  if (typeof exp !== "number" || exp <= now) return null;
  return { userId: sub, role };
}

function parseJson(part: string): Record<string, unknown> | null {
  const bytes = fromBase64url(part);
  if (!bytes) return null;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Set-Cookie value. HttpOnly: page scripts cannot read it. SameSite=Lax: other sites' forms do not send it. */
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

/** Set-Cookie value that removes the session cookie (로그아웃). Same name, path and flags, so the browser replaces it. */
export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

/** The value of one cookie from a Cookie header, or undefined. */
/** The configured signing key when it is long enough, otherwise null (not set, or too short to sign safely). */
export function usableSecret(value: unknown): string | null {
  return typeof value === "string" && value.length >= SECRET_MIN_LENGTH ? value : null;
}

/**
 * The user behind the session cookie in a Cookie header, or null. Without a usable key the cookie is ignored
 * (treated as signed out) instead of failing, so a missing secret cannot turn every API into a 500.
 */
export async function sessionFromCookie(
  header: string | undefined, secret: string | null, now = Math.floor(Date.now() / 1000),
): Promise<SessionUser | null> {
  const token = readCookie(header, SESSION_COOKIE);
  if (!token || secret === null) return null;
  return verifySession(token, secret, now);
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const pair of header.split(";")) {
    const at = pair.indexOf("=");
    if (at > 0 && pair.slice(0, at).trim() === name) return pair.slice(at + 1).trim();
  }
  return undefined;
}
