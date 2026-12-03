// 회원가입·로그인 API, mounted at /api/auth (명세 (2)-필수1, button_action.md 0절 "로그인"·9절).
// Both answer with the user and set the JWT cookie, so signing up also signs in.
// No Idempotency-Key: keys are per user and nobody is signed in yet; users.email UNIQUE stops a double sign-up.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { SignedInUser, UserRole } from "@api/users";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { sessionCookie, signSession } from "./auth-jwt";
import { checkPassword, hashPassword, needsRehash } from "./auth-password";
import { EMAIL_TAKEN, LOGIN_FAILED, LoginBody, SignupBody } from "./auth-schema";
import { jwtSecret } from "./auth-session";

export const authRouter = Router();

interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  role: UserRole;
}

async function signIn(res: Response, user: SignedInUser, secret: string, status: number) {
  const token = await signSession({ userId: user.id, role: user.role }, secret);
  res.append("Set-Cookie", sessionCookie(token));
  ok(res, user, { status });
}

authRouter.post("/signup", async (req, res) => {
  // Read first: without a key, nothing is saved (no account left behind that never got its cookie).
  const secret = jwtSecret();
  const { email, password } = parseInput(SignupBody, req.body);
  // Checked before hashing so a taken email does not spend bcrypt time; the UNIQUE catch below covers two at once.
  const taken = await env.DB.prepare("SELECT 1 AS x FROM users WHERE email = ?").bind(email).first();
  if (taken) throw new ApiError(409, "CONFLICT", EMAIL_TAKEN);

  const user: SignedInUser = { id: crypto.randomUUID(), email, role: "user" };
  try {
    await env.DB.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").bind(user.id, email, hashPassword(password)).run();
  } catch (error) {
    if (/UNIQUE constraint failed: users\.email/.test(String(error))) throw new ApiError(409, "CONFLICT", EMAIL_TAKEN);
    throw error;
  }
  await signIn(res, user, secret, 201);
});

authRouter.post("/login", async (req, res) => {
  const secret = jwtSecret();
  const { email, password } = parseInput(LoginBody, req.body);
  const row = await env.DB.prepare("SELECT id, email, password_hash, role FROM users WHERE email = ?").bind(email).first<UserRow>();
  // checkPassword runs bcrypt even without a row, so a missing account answers as slowly as a wrong password.
  if (!checkPassword(password, row?.password_hash) || !row?.password_hash) throw new ApiError(401, "UNAUTHORIZED", LOGIN_FAILED);
  if (needsRehash(row.password_hash)) await upgradeHash(row.id, row.password_hash, password);
  await signIn(res, { id: row.id, email: row.email, role: row.role }, secret, 200);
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
