// Inputs of 회원가입·로그인·내 정보 (명세 (2)-필수1, button_action.md 0절 "로그인"·5절 "테마"·9절). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { Me, UserRole } from "@api/users";
import { staffLevel } from "./sanctions-schema";

/** Longest address a mail system accepts (RFC 5321). The users table checks the same number. */
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
/** bcrypt reads only the first 72 bytes; a longer password is refused instead of being cut without telling. */
export const PASSWORD_MAX_BYTES = 72;
/** 아이디 3–30자 (front/src/utils/login.ts LOGIN_ID_MIN_LENGTH·MAX_LENGTH). The users table checks the same numbers. */
export const LOGIN_ID_MIN = 3;
export const LOGIN_ID_MAX = 30;
/** 닉네임 2–10자: 10 is the blog settings 별명 box (front/src/dummy/blog-settings.ts BLOG_INFO_MAX.nick). */
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 10;

/** One answer for "no such 아이디/이메일" and "wrong password", so the screen does not tell which one exists. */
export const LOGIN_FAILED = "아이디 또는 비밀번호가 맞지 않아요.";
/** Same sentence as the sign-up screen (front/src/utils/login.ts LOGIN_FORM_ERRORS.taken). */
export const EMAIL_TAKEN = "이미 가입된 이메일이에요. 로그인해 주세요.";
export const LOGIN_ID_TAKEN = "이미 쓰고 있는 아이디예요.";

const Email = z
  .string({ error: "이메일을 글자로 보내 주세요." })
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, `이메일은 ${EMAIL_MAX}자까지 쓸 수 있어요.`)
  .pipe(z.email("이메일 형식이 올바르지 않아요."));

/** Lower-cased like the email, so "Hana" and "hana" are one 아이디. No "@", so login can tell it from an email. */
const LoginId = z
  .string({ error: "아이디를 글자로 보내 주세요." })
  .trim()
  .toLowerCase()
  .min(LOGIN_ID_MIN, `아이디는 ${LOGIN_ID_MIN}자 이상 입력해 주세요.`)
  .max(LOGIN_ID_MAX, `아이디는 ${LOGIN_ID_MAX}자까지 쓸 수 있어요.`)
  .regex(/^[a-z0-9._-]+$/, "아이디는 영문·숫자와 밑줄(_)·마침표(.)·하이픈(-)만 쓸 수 있어요.");

/**
 * Characters as SQLite length() counts them (code points). String .length counts UTF-16 units, so "😀" would be 2:
 * it would pass min 2 here and then fail the users CHECK as one character (a 500), or count 6 emoji as 12 (#112 review).
 */
export const characters = (value: string) => [...value].length;

/** Also the 별명 of PATCH /api/blog (blog-profile-schema.ts), so sign-up and the blog settings accept the same names. */
export const Nickname = z
  .string({ error: "닉네임을 글자로 보내 주세요." })
  .trim()
  .refine((value) => characters(value) >= NICKNAME_MIN, `닉네임은 ${NICKNAME_MIN}자 이상 입력해 주세요.`)
  .refine((value) => characters(value) <= NICKNAME_MAX, `닉네임은 ${NICKNAME_MAX}자까지 쓸 수 있어요.`);

/** Not trimmed: spaces are part of the password. */
const PasswordText = z
  .string({ error: "비밀번호를 글자로 보내 주세요." })
  .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES, {
    message: `비밀번호가 너무 길어요(영문 ${PASSWORD_MAX_BYTES}자, 한글 24자까지).`,
  });

export const SignupBody = z.strictObject({
  nickname: Nickname,
  loginId: LoginId,
  email: Email,
  password: PasswordText.check(z.minLength(PASSWORD_MIN, `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`)),
});

/**
 * One box for the 아이디 or the 이메일: with "@" it is looked up as an email, otherwise as an 아이디.
 * Only trimmed and lower-cased, not shape-checked, so a wrong value gets the same 401 as a missing account.
 * Login does not apply the 8-character rule either: a wrong password of any length gets the same 401.
 */
export const LoginBody = z.strictObject({
  loginId: z
    .string({ error: "아이디(이메일)를 글자로 보내 주세요." })
    .trim()
    .toLowerCase()
    .min(1, "아이디(이메일)를 입력해 주세요.")
    .max(EMAIL_MAX, `아이디(이메일)는 ${EMAIL_MAX}자까지 쓸 수 있어요.`),
  password: PasswordText.check(z.minLength(1, "비밀번호를 입력해 주세요.")),
});

/** Which users column a login value is looked up in. */
export const loginColumn = (loginId: string): "email" | "login_id" => (loginId.includes("@") ? "email" : "login_id");

/** PATCH /api/me (#105). Only the theme for now; unknown boxes are refused so a typo does not answer 200 doing nothing. */
export const PatchMeBody = z.strictObject({
  theme: z.enum(["light", "dark"], { error: "테마는 light 또는 dark만 저장할 수 있어요." }),
});

/** The users columns GET·PATCH /api/me read. */
/** 매니저인지는 user_managers 행으로 (#477). UPDATE … RETURNING에도 쓰여 표 이름(users.id)을 적는다. */
export const ME_COLUMNS = "id, email, login_id, nickname, role, theme, EXISTS (SELECT 1 FROM user_managers m WHERE m.user_id = users.id) AS is_manager";

export interface MeRow {
  id: string;
  email: string;
  login_id: string | null;
  nickname: string | null;
  role: UserRole;
  theme: Me["theme"];
  is_manager?: number | null;
}

/** The answer for a users row, or null when the row is gone (a deleted account whose JWT has not ended yet). */
export const meFromRow = (row: MeRow | null): Me | null =>
  row && {
    id: row.id,
    email: row.email,
    loginId: row.login_id,
    nickname: row.nickname,
    role: row.role,
    staff: staffLevel(row.role, row.is_manager),
    theme: row.theme,
  };
