// Front-only sign-in for local work (localhost) while the screens are built without the backend.
// In `vite` dev mode the forms use this instead of /api/auth/*: 회원가입 and 로그인 always succeed and the
// signed-in account is kept in localStorage. A production build never uses it. Set VITE_AUTH_MODE=api in dev to
// send the forms to the backend instead. Passwords are never stored.
import type { SignInResult } from "@/utils/login";

export const LOCAL_SESSION_KEY = "blog.localSession";
export const LOCAL_ACCOUNTS_KEY = "blog.localAccounts";

export type LocalUser = { nickname: string; loginId: string; email: string };

/** True in `vite` dev (and tests) unless VITE_AUTH_MODE=api; always false in a production build. */
export function usesLocalAuth(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_AUTH_MODE !== "api";
}

function readAccounts(): LocalUser[] {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function signIn(user: LocalUser): SignInResult {
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  return { ok: true };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Saves the new account (replacing one with the same 아이디 or 이메일) and signs it in at once. */
export function localSignUp(user: LocalUser): SignInResult {
  const clean = { nickname: user.nickname.trim(), loginId: user.loginId.trim().toLowerCase(), email: user.email.trim() };
  const others = readAccounts().filter((a) => !same(a.loginId, clean.loginId) && !same(a.email, clean.email));
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify([...others, clean]));
  return signIn(clean);
}

/** Signs in with an 아이디 or 이메일. Any password works; an unknown ID signs in as itself. */
export function localSignIn(id: string): SignInResult {
  const key = id.trim();
  const known = readAccounts().find((a) => same(a.loginId, key) || same(a.email, key));
  return signIn(known ?? { nickname: key, loginId: key.toLowerCase(), email: key.includes("@") ? key : "" });
}

/** The account signed in on this browser, or null. */
export function localUser(): LocalUser | null {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY) ?? "null");
  } catch {
    return null;
  }
}
