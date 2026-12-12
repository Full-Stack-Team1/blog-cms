// 회원가입·로그인 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절). Types only.
// Signing up or in answers with the user and sets the JWT in an HttpOnly cookie; the screen never sees the token.
import type { ApiFail } from "./common";

/** 일반 사용자 `user`, 관리자 `admin` (명세 (2)-필수2). */
export type UserRole = "user" | "admin";

/** 운영 단계 (#477): 운영자 `admin`(users.role) · 매니저 `manager`(user_managers) · 일반 `user`. */
export type StaffLevel = "admin" | "manager" | "user";

/** 제재 종류 (#477): 차단 `ban`(로그인 불가) · 활동정지 `suspend`(글·댓글·방명록 쓰기 불가, 쪽지는 됨). */
export type SanctionKind = "ban" | "suspend";

/**
 * 지금 걸려 있는 제재 (#477). `days`·`until`이 null이면 영구. 403 BANNED·SUSPENDED 응답에도 reason·days·until이
 * 같은 이름으로 함께 온다.
 */
export interface Sanction {
  kind: SanctionKind;
  reason: string;
  days: number | null;
  until: string | null;
}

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
  /** 운영 단계 (#477). 매니저도 운영자 모드(사용자 관리)에 들어간다. */
  staff: StaffLevel;
  theme: Theme;
}

/**
 * One member in 관리자 페이지 (GET /api/admin/users, PATCH /api/admin/users/:id → data, #252).
 * `loginId`·`nickname` are null only for accounts made before they existed (or by Google sign-in later).
 */
export interface AdminUser {
  id: string;
  loginId: string | null;
  nickname: string | null;
  email: string;
  role: UserRole;
  /** 운영 단계 (#477). */
  staff: StaffLevel;
  /** 지금 걸려 있는 차단·활동정지, 없으면 null (#477). */
  sanction: Sanction | null;
  createdAt: string;
}

/** PUT /api/admin/users/:id/sanction body (#477). `days` null = 영구, 1~3650일. `reason` 1~200자. */
export interface SanctionBody {
  kind: SanctionKind;
  days: number | null;
  reason: string;
}

/**
 * GET /api/admin/users?q=&page= → data: newest sign-up first, `pageSize` (20) a page, pages from 1. `total` counts every
 * match; a page past the last one has empty `items`. `q` matches 아이디·닉네임·이메일 in part (100자까지).
 */
export interface AdminUserPage {
  items: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * PATCH /api/admin/users/:id body (Idempotency-Key needed, no If-Match). The new role counts from the next request,
 * without signing in again. 400 taking admin from oneself, 409 taking it from the last admin, 404 no such member.
 */
export interface PatchAdminUserBody {
  /** 권한부여 (#477): 운영자 admin · 매니저 manager · 일반 user. 운영자만 바꿀 수 있다. */
  role: StaffLevel;
}

/** PATCH /api/me body. No Idempotency-Key or If-Match: saving the same theme twice ends the same, and the last click wins. */
export interface PatchMeBody {
  theme: Theme;
}
