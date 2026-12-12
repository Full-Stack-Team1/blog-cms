// Sign-in rules (button_action.md 9): where the Google sign-in starts and comes back to, and the e-mail and password sign-in.
import { announceSanction, sanctionFromBody } from "@/utils/sanction";
import { blogHref } from "@/utils/blog-routes";
import { BLOG_INFO_MAX } from "@/dummy/blog-settings";

/** Backend route that sends the browser to Google (feat/backend-auth-google-login). */
export const GOOGLE_START_PATH = "/api/auth/google/start";

/** Error codes the backend callback puts in /login?error=. Anything else shows the generic message. */
export const LOGIN_ERRORS = {
  denied: "Google 로그인을 취소했어요.",
  failed: "로그인하지 못했어요. 잠시 후 다시 시도해 주세요.",
  exists: "이 이메일로 가입한 계정이 있어요. 이메일과 비밀번호로 로그인해 주세요.",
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

/** Backend routes for the e-mail and password account (feat/backend-auth, #86). Both set the session cookie. */
export const EMAIL_LOGIN_PATH = "/api/auth/login";
export const EMAIL_SIGNUP_PATH = "/api/auth/signup";
/** A new password needs 8 characters or more (#86); bcrypt reads at most 72 bytes, so the backend refuses anything longer. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/** 아이디 rules for a new account: 3–30 letters, digits, _ . - (stored in lower case). */
export const LOGIN_ID_MIN_LENGTH = 3;
export const LOGIN_ID_MAX_LENGTH = 30;
export const NICKNAME_MIN_LENGTH = 2;
/** The same 10 as the 블로그 설정 "별명" box, so a nickname chosen at sign-up can be shown and edited there (#107, #108). */
export const NICKNAME_MAX_LENGTH = BLOG_INFO_MAX.nick;
/**
 * Characters as a person (and the server, #112) counts them: an emoji is one, though `.length` counts it as two
 * (UTF-16). The 닉네임 limits use this, so the screen and the server agree on what fits.
 */
export const charCount = (text: string) => [...text].length;
/** What the 닉네임 box keeps: at most NICKNAME_MAX_LENGTH characters, counted like charCount. */
export const clipNickname = (text: string) => (charCount(text) > NICKNAME_MAX_LENGTH ? [...text].slice(0, NICKNAME_MAX_LENGTH).join("") : text);
const LOGIN_ID_SHAPE = /^[A-Za-z0-9._-]+$/;
export const LOGIN_ID_HELP = `${LOGIN_ID_MIN_LENGTH}~${LOGIN_ID_MAX_LENGTH}자의 영문·숫자와 밑줄(_)·마침표(.)·하이픈(-)만 쓸 수 있어요. 대문자는 소문자로 저장돼요.`;

/** What the sign-in and sign-up forms say before or after asking the backend. */
export const LOGIN_FORM_ERRORS = {
  empty: "아이디(이메일)와 비밀번호를 입력해 주세요.",
  signupEmpty: "닉네임·아이디·이메일·비밀번호를 모두 입력해 주세요.",
  nickname: `닉네임은 ${NICKNAME_MIN_LENGTH}~${NICKNAME_MAX_LENGTH}자로 입력해 주세요.`,
  loginIdShort: `아이디는 ${LOGIN_ID_MIN_LENGTH}자 이상 입력해 주세요.`,
  loginIdLong: `아이디는 ${LOGIN_ID_MAX_LENGTH}자까지 쓸 수 있어요.`,
  loginIdShape: "아이디는 영문·숫자와 밑줄(_)·마침표(.)·하이픈(-)만 쓸 수 있어요.",
  email: "이메일 형식으로 입력해 주세요.",
  tooLong: `비밀번호는 ${PASSWORD_MAX_BYTES}바이트(영문 ${PASSWORD_MAX_BYTES}자) 이하로 입력해 주세요.`,
  tooShort: `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상으로 입력해 주세요.`,
  mismatch: "비밀번호가 일치하지 않아요.",
  wrong: "아이디 또는 비밀번호가 맞지 않아요.",
  taken: "이미 가입된 이메일이에요. 로그인해 주세요.",
  agree: "이용약관과 개인정보 처리방침에 동의해 주세요.",
  failed: LOGIN_ERRORS.failed,
  signupFailed: "회원가입하지 못했어요. 잠시 후 다시 시도해 주세요.",
} as const;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tooLong = (password: string) => new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES;

/** Checks the sign-in form before sending it; null when it may be sent. One box takes the 아이디 or the 이메일. */
export function checkLoginForm(id: string, password: string): string | null {
  if (!id.trim() || !password) return LOGIN_FORM_ERRORS.empty;
  if (tooLong(password)) return LOGIN_FORM_ERRORS.tooLong;
  return null;
}

export type SignupFields = { nickname: string; loginId: string; email: string; password: string; confirm: string };

/** The 아이디 rule's message, or null when it passes. */
export function loginIdProblem(loginId: string): string | null {
  if (loginId.length < LOGIN_ID_MIN_LENGTH) return LOGIN_FORM_ERRORS.loginIdShort;
  if (loginId.length > LOGIN_ID_MAX_LENGTH) return LOGIN_FORM_ERRORS.loginIdLong;
  if (!LOGIN_ID_SHAPE.test(loginId)) return LOGIN_FORM_ERRORS.loginIdShape;
  return null;
}

/** Checks the sign-up form: every box filled, 닉네임 2~10자, the 아이디 rule, e-mail shape, 8 characters to 72 bytes, and the two passwords match. */
export function checkSignupForm(f: SignupFields): string | null {
  if (!f.nickname.trim() || !f.loginId.trim() || !f.email.trim() || !f.password) return LOGIN_FORM_ERRORS.signupEmpty;
  const nickname = charCount(f.nickname.trim());
  if (nickname < NICKNAME_MIN_LENGTH || nickname > NICKNAME_MAX_LENGTH) return LOGIN_FORM_ERRORS.nickname;
  const idProblem = loginIdProblem(f.loginId.trim());
  if (idProblem) return idProblem;
  if (!EMAIL_SHAPE.test(f.email.trim())) return LOGIN_FORM_ERRORS.email;
  if (f.password.length < PASSWORD_MIN_LENGTH) return LOGIN_FORM_ERRORS.tooShort;
  if (tooLong(f.password)) return LOGIN_FORM_ERRORS.tooLong;
  if (f.password !== f.confirm) return LOGIN_FORM_ERRORS.mismatch;
  return null;
}

export type SignInResult = { ok: true } | { ok: false; message: string };

/**
 * Posts the e-mail and password. Any 2xx means the session cookie is set.
 * `known` maps a status to our own sentence (401 sign-in, 409 sign-up); 400 and 429 show the backend's Korean sentence
 * (`error`, api/common.ts); anything else, and no connection, shows the generic message.
 */
async function postAccount(path: string, account: Record<string, string>, known: Record<number, string>, send: typeof fetch, failed: string = LOGIN_FORM_ERRORS.failed): Promise<SignInResult> {
  try {
    const res = await send(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      credentials: "same-origin",
      body: JSON.stringify(account),
    });
    if (res.ok) return { ok: true };
    // 차단 (#477): 안내 창(차단사유·차단기간)을 띄우고, 창을 닫으면 메인으로 간다(components/sanction).
    if (res.status === 403) {
      const sanction = sanctionFromBody(await res.json().catch(() => null));
      if (sanction) {
        announceSanction(sanction);
        return { ok: false, message: "차단된 유저입니다." };
      }
    }
    if (known[res.status]) return { ok: false, message: known[res.status] };
    if (res.status === 400 || res.status === 409 || res.status === 429) {
      const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
      if (typeof body?.error === "string" && body.error) return { ok: false, message: body.error };
    }
    return { ok: false, message: failed };
  } catch {
    return { ok: false, message: failed };
  }
}

/** Sign in. 401 is one message for a missing e-mail, a wrong password and a Google-only account (#86), so the screen never says which. */
export function signInWithEmail(loginId: string, password: string, send: typeof fetch = fetch): Promise<SignInResult> {
  return postAccount(EMAIL_LOGIN_PATH, { loginId: loginId.trim(), password }, { 401: LOGIN_FORM_ERRORS.wrong }, send);
}

/** Sign up; the backend signs the new account in at once (201). 409 is an e-mail that already has an account. */
export function signUpWithEmail(account: { nickname: string; loginId: string; email: string; password: string }, send: typeof fetch = fetch): Promise<SignInResult> {
  return postAccount(EMAIL_SIGNUP_PATH, { nickname: account.nickname.trim(), loginId: account.loginId.trim(), email: account.email.trim(), password: account.password }, {}, send, LOGIN_FORM_ERRORS.signupFailed);
}
