// Google 로그인 rules (명세 (2)-필수1 "소셜 로그인", button_action.md 9절). No Workers imports, so it is unit-tested.
// The flow: /api/auth/google/start sends the browser to Google with a random state kept in a short cookie;
// Google sends it back to /api/auth/google/callback, which checks the state, trades the code for the Google account,
// then finds or makes our user and sets the same session cookie as the e-mail login.

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
export const CALLBACK_PATH = "/api/auth/google/callback";

/** Holds "state|next" between start and callback; only sent to the callback path. */
export const STATE_COOKIE = "google_state";
const STATE_SECONDS = 10 * 60;

/** Same rule as the screen's safeNext (front/src/utils/login.ts): only an address inside this site. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}

/** Local wrangler dev is plain http; everything else (workers.dev) is https. */
export function callbackUrl(host: string): string {
  const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}${CALLBACK_PATH}`;
}

export function authUrl(clientId: string, redirectUri: string, state: string): string {
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `${GOOGLE_AUTH_URL}?${query}`;
}

export function stateCookie(state: string, next: string): string {
  return `${STATE_COOKIE}=${encodeURIComponent(`${state}|${next}`)}; Max-Age=${STATE_SECONDS}; Path=${CALLBACK_PATH}; HttpOnly; Secure; SameSite=Lax`;
}
export function clearedStateCookie(): string {
  return `${STATE_COOKIE}=; Max-Age=0; Path=${CALLBACK_PATH}; HttpOnly; Secure; SameSite=Lax`;
}

/** The state and next saved by start, or null when the cookie is missing or broken. */
export function readStateCookie(cookieHeader: string | undefined): { state: string; next: string } | null {
  const raw = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1);
  if (!raw) return null;
  let value: string;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const bar = value.indexOf("|");
  if (bar < 1) return null;
  return { state: value.slice(0, bar), next: safeNext(value.slice(bar + 1)) };
}

/** Compares without stopping at the first different character. */
export function sameState(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface GoogleAccount {
  sub: string;
  email: string;
  name: string | null;
}

/** The fields we use from the userinfo answer; null unless it has an id and a verified e-mail. */
export function readGoogleAccount(body: unknown): GoogleAccount | null {
  if (!body || typeof body !== "object") return null;
  const { sub, email, email_verified: verified, name } = body as Record<string, unknown>;
  if (typeof sub !== "string" || !sub || sub.length > 255) return null;
  if (typeof email !== "string" || verified !== true) return null;
  const clean = email.trim().toLowerCase();
  if (clean.length < 3 || clean.length > 254) return null;
  return { sub, email: clean, name: typeof name === "string" ? name : null };
}

/** 닉네임 for a new Google account: the Google name cut to 10 characters, or null when shorter than 2 (users.nickname rule). */
export function nicknameFrom(name: string | null): string | null {
  const chars = [...(name ?? "").trim()].slice(0, 10);
  return chars.length >= 2 ? chars.join("") : null;
}

/** Where the callback sends the browser when something fails; the screen shows LOGIN_ERRORS[code]. */
export const loginErrorPath = (code: "denied" | "failed" | "exists") => `/login?error=${code}`;

/** 차단된 Google 계정 (#477): /login?error=banned&reason=…&days=…&until=… (영구면 days·until 없음). */
export function bannedLoginPath(s: { reason: string; days: number | null; until: string | null }): string {
  const q = new URLSearchParams({ error: "banned", reason: s.reason });
  if (s.days !== null) q.set("days", String(s.days));
  if (s.until !== null) q.set("until", s.until);
  return `/login?${q}`;
}

/**
 * The Google e-mail already belongs to an e-mail-and-password account. It is never linked on its own: sign-up does not
 * prove the e-mail, so someone could sign up with another person's address first and then share their Google account.
 */
export class EmailAccountExists extends Error {
  constructor() {
    super("An e-mail account already uses this Google e-mail");
  }
}
