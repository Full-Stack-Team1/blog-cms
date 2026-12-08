// 회원가입·로그인 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절). Types only.
// Signing up or in answers with the user and sets the JWT in an HttpOnly cookie; the screen never sees the token.
import type { ApiFail } from "./common";

/** 일반 사용자 `user`, 관리자 `admin` (명세 (2)-필수2). */
export type UserRole = "user" | "admin";

/**
 * POST /api/auth/signup body. The server trims every box but the password, lower-cases `email` and `loginId`.
 * nickname 2–10자; loginId 3–30자 of a-z 0-9 _ . - (no "@"); password 8자 이상, 72바이트까지.
 */
export interface SignupBody {
  nickname: string;
  loginId: string;
  email: string;
  password: string;
}

/** POST /api/auth/login body. `loginId` is the 아이디 or, when it has "@", the 이메일. */
export interface LoginBody {
  loginId: string;
  password: string;
}

/**
 * POST /api/auth/signup (201) and POST /api/auth/login (200) → data.
 * `loginId`·`nickname` are null only for accounts made before they existed (or by Google sign-in later).
 */
export interface SignedInUser {
  id: string;
  email: string;
  loginId: string | null;
  nickname: string | null;
  role: UserRole;
}

/** POST /api/auth/signup 409 body: `field` says which box is already taken, so the screen can point at it. */
export type SignupConflict = ApiFail & { field: "email" | "loginId" };

/** 테마 (button_action.md 5절): the two values front/src/contexts/theme.tsx uses. */
export type Theme = "light" | "dark";

/**
 * GET /api/me and PATCH /api/me → data. `role` is read from the users table on every request, so a role changed by
 * an admin shows without signing in again. `loginId`·`nickname` are null only for accounts made before they existed.
 */
export interface Me {
  id: string;
  email: string;
  loginId: string | null;
  nickname: string | null;
  role: UserRole;
  theme: Theme;
}

/** PATCH /api/me body. No Idempotency-Key or If-Match: saving the same theme twice ends the same, and the last click wins. */
export interface PatchMeBody {
  theme: Theme;
}
