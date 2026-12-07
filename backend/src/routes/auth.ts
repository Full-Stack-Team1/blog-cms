// 회원가입·로그인 API, mounted at /api/auth (명세 (2)-필수1, button_action.md 0절 "로그인"·9절).
// Both answer with the user and set the JWT cookie, so signing up also signs in.
// No Idempotency-Key: keys are per user and nobody is signed in yet; UNIQUE email and login_id stop a double sign-up.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { SignedInUser, UserRole } from "@api/users";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { sessionCookie, signSession } from "./auth-jwt";
import { checkPassword, hashPassword, needsRehash } from "./auth-password";
import { EMAIL_TAKEN, LOGIN_FAILED, LOGIN_ID_TAKEN, LoginBody, SignupBody, loginColumn } from "./auth-schema";
import { jwtSecret } from "./auth-session";

export const authRouter = Router();

interface UserRow {
  id: string;
  email: string;
  login_id: string | null;
  nickname: string | null;
  password_hash: string | null;
  role: UserRole;
}

const USER_COLUMNS = "id, email, login_id, nickname, password_hash, role";
// Fixed statements per column (never a value joined into SQL); the column comes from loginColumn().
const FIND_USER = {
  email: `SELECT ${USER_COLUMNS} FROM users WHERE email = ?`,
  login_id: `SELECT ${USER_COLUMNS} FROM users WHERE login_id = ?`,
} as const;

/** 409 for a taken email or 아이디; `field` tells the screen which box (SignupConflict in /api/users.ts). */
const taken = (field: "email" | "loginId") =>
  new ApiError(409, "CONFLICT", field === "email" ? EMAIL_TAKEN : LOGIN_ID_TAKEN, { field });

async function signIn(res: Response, user: SignedInUser, secret: string, status: number) {
  const token = await signSession({ userId: user.id, role: user.role }, secret);
  res.append("Set-Cookie", sessionCookie(token));
  ok(res, user, { status });
}

authRouter.post("/signup", async (req, res) => {
  // Read first: without a key, nothing is saved (no account left behind that never got its cookie).
  const secret = jwtSecret();
  const { nickname, loginId, email, password } = parseInput(SignupBody, req.body);
  // Checked before hashing so a taken value does not spend bcrypt time; the UNIQUE catch below covers two at once.
  // When both are taken the email answers first: that person most likely has an account already.
  const found = await env.DB.prepare("SELECT email FROM users WHERE email = ? OR login_id = ? ORDER BY email = ? DESC LIMIT 1")
    .bind(email, loginId, email)
    .first<{ email: string }>();
  if (found) throw taken(found.email === email ? "email" : "loginId");

  const user: SignedInUser = { id: crypto.randomUUID(), email, loginId, nickname, role: "user" };
  try {
    await env.DB.prepare("INSERT INTO users (id, email, login_id, nickname, password_hash) VALUES (?, ?, ?, ?, ?)")
      .bind(user.id, email, loginId, nickname, hashPassword(password))
      .run();
  } catch (error) {
    if (/UNIQUE constraint failed: users\.email/.test(String(error))) throw taken("email");
    if (/UNIQUE constraint failed: users\.login_id/.test(String(error))) throw taken("loginId");
    throw error;
  }
  await signIn(res, user, secret, 201);
});

authRouter.post("/login", async (req, res) => {
  const secret = jwtSecret();
  const { loginId, password } = parseInput(LoginBody, req.body);
  const row = await env.DB.prepare(FIND_USER[loginColumn(loginId)]).bind(loginId).first<UserRow>();
  // checkPassword runs bcrypt even without a row, so a missing account answers as slowly as a wrong password.
  if (!checkPassword(password, row?.password_hash) || !row?.password_hash) throw new ApiError(401, "UNAUTHORIZED", LOGIN_FAILED);
  if (needsRehash(row.password_hash)) await upgradeHash(row.id, row.password_hash, password);
  await signIn(res, { id: row.id, email: row.email, loginId: row.login_id, nickname: row.nickname, role: row.role }, secret, 200);
});

/**
 * Saves the password again with today's BCRYPT_COST, so raising the cost (Paid plan, #78) reaches existing accounts
 * at their next login. Only replaces the hash that was checked, so a password changed meanwhile is not overwritten.
 * A failure here is logged and the login still succeeds; the next login tries again.
 */
async function upgradeHash(userId: string, oldHash: string, password: string) {
  try {
    await env.DB.prepare(
      "UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND password_hash = ?",
    )
      .bind(hashPassword(password), userId, oldHash)
      .run();
  } catch (error) {
    console.error("password rehash failed", error);
  }
}
