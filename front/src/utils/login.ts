// Where the Google sign-in starts and where it comes back to (button_action.md 9).
import { blogHref } from "@/utils/blog-routes";

/** Backend route that sends the browser to Google (feat/backend-auth-google-login). */
export const GOOGLE_START_PATH = "/api/auth/google/start";

/** Error codes the backend callback puts in /login?error=. Anything else shows the generic message. */
export const LOGIN_ERRORS = {
  denied: "Google 로그인을 취소했어요.",
  failed: "로그인하지 못했어요. 잠시 후 다시 시도해 주세요.",
} as const;
export const LOGIN_ERROR_FALLBACK = LOGIN_ERRORS.failed;

/** Only an address inside this site ("/…", not "//…" or "/\…") may be the place to return to; anything else goes to the blog. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return blogHref.feed;
  return next;
}

export function googleStartHref(next: string | null | undefined): string {
  return `${GOOGLE_START_PATH}?${new URLSearchParams({ next: safeNext(next) })}`;
}

/** The message for /login?error=, or null when there is none. Unknown codes show the generic message, never text from the address. */
export function loginError(code: string | null): string | null {
  if (!code) return null;
  return code in LOGIN_ERRORS ? LOGIN_ERRORS[code as keyof typeof LOGIN_ERRORS] : LOGIN_ERROR_FALLBACK;
}
