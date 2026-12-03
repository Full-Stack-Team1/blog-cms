// 회원가입·로그인 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절). Types only.
// Signing up or in answers with the user and sets the JWT in an HttpOnly cookie; the screen never sees the token.

/** 일반 사용자 `user`, 관리자 `admin` (명세 (2)-필수2). */
export type UserRole = "user" | "admin";

/** POST /api/auth/signup and POST /api/auth/login body. The email is trimmed and lower-cased by the server. */
export interface AuthBody {
  email: string;
  password: string;
}

/** POST /api/auth/signup (201) and POST /api/auth/login (200) → data. */
export interface SignedInUser {
  id: string;
  email: string;
  role: UserRole;
}
