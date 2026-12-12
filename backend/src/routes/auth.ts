// 회원가입·로그인 API, mounted at /api/auth (명세 (2)-필수1, button_action.md 0절 "로그인"·9절).
// Both answer with the user and set the JWT cookie, so signing up also signs in.
// No Idempotency-Key: keys are per user and nobody is signed in yet; UNIQUE email and login_id stop a double sign-up.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { SignedInUser, UserRole } from "@api/users";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  EmailAccountExists, GOOGLE_TOKEN_URL, bannedLoginPath, GOOGLE_USERINFO_URL, authUrl, callbackUrl, clearedStateCookie, loginErrorPath, nicknameFrom,
  readGoogleAccount, readStateCookie, safeNext, sameState, stateCookie, type GoogleAccount,
} from "./auth-google";
import { sessionCookie, signSession } from "./auth-jwt";
import { checkPassword, hashPassword, needsRehash } from "./auth-password";
import { EMAIL_TAKEN, LOGIN_FAILED, LOGIN_ID_TAKEN, LoginBody, SignupBody, loginColumn } from "./auth-schema";
import { jwtSecret } from "./auth-session";
import { sanctionOf } from "../http/sanctions";
import { sanctionError } from "./sanctions-schema";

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
  // 차단 (#477): 비밀번호가 맞아도 쿠키를 주지 않고 403 BANNED + 사유·기간. 화면은 안내를 띄우고 메인으로 보낸다.
  const sanction = await sanctionOf(env.DB, row.id);
  if (sanction?.kind === "ban") throw sanctionError(sanction);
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

/** GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from `wrangler secret put` (production) or /.dev.vars (local); null when either is missing. */
function googleConfig(): { clientId: string; clientSecret: string } | null {
  const vars = env as unknown as Record<string, unknown>;
  const clientId = vars.GOOGLE_CLIENT_ID;
  const clientSecret = vars.GOOGLE_CLIENT_SECRET;
  if (typeof clientId !== "string" || !clientId || typeof clientSecret !== "string" || !clientSecret) return null;
  return { clientId, clientSecret };
}

/** [Google로 로그인]: the button links here with ?next=; the browser goes to Google's account chooser. */
authRouter.get("/google/start", (req, res) => {
  const config = googleConfig();
  if (!config) {
    console.error("Google login is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)");
    res.redirect(302, loginErrorPath("failed"));
    return;
  }
  const state = crypto.randomUUID();
  res.append("Set-Cookie", stateCookie(state, safeNext(req.query.next)));
  res.redirect(302, authUrl(config.clientId, callbackUrl(req.get("host") ?? ""), state));
});

/** Google sends the browser back here. Every failure goes to /login?error= (never a JSON page in the middle of a sign-in). */
authRouter.get("/google/callback", async (req, res) => {
  res.append("Set-Cookie", clearedStateCookie());
  if (req.query.error) {
    res.redirect(302, loginErrorPath("denied"));
    return;
  }
  try {
    const config = googleConfig();
    const saved = readStateCookie(req.get("cookie"));
    const { code, state } = req.query;
    if (!config || !saved || typeof code !== "string" || typeof state !== "string" || !sameState(state, saved.state)) {
      throw new Error("Google callback: missing config, state cookie, code or state");
    }
    const account = await fetchGoogleAccount(code, config, callbackUrl(req.get("host") ?? ""));
    const user = await findOrCreateGoogleUser(account);
    // 차단 (#477): 쿠키 없이 로그인 화면으로, 사유·기간은 주소에 실어 화면이 안내를 띄운다.
    const sanction = await sanctionOf(env.DB, user.id);
    if (sanction?.kind === "ban") {
      res.redirect(302, bannedLoginPath(sanction));
      return;
    }
    const token = await signSession({ userId: user.id, role: user.role }, jwtSecret());
    res.append("Set-Cookie", sessionCookie(token));
    res.redirect(302, saved.next);
  } catch (error) {
    if (error instanceof EmailAccountExists) {
      res.redirect(302, loginErrorPath("exists"));
      return;
    }
    console.error("Google login failed", error);
    res.redirect(302, loginErrorPath("failed"));
  }
});

/** Trades the one-time code for an access token, then reads the account it belongs to. */
async function fetchGoogleAccount(code: string, config: { clientId: string; clientSecret: string }, redirectUri: string): Promise<GoogleAccount> {
  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error(`Google token exchange answered ${tokenRes.status}`);
  const { access_token: accessToken } = (await tokenRes.json()) as { access_token?: unknown };
  if (typeof accessToken !== "string") throw new Error("Google token exchange gave no access_token");
  const infoRes = await fetch(GOOGLE_USERINFO_URL, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!infoRes.ok) throw new Error(`Google userinfo answered ${infoRes.status}`);
  const account = readGoogleAccount(await infoRes.json());
  if (!account) throw new Error("Google account has no id or no verified e-mail");
  return account;
}

/**
 * The same Google account always signs in as the same user; otherwise a new user is made (no password; 아이디 empty
 * until they set one). An account that already has this e-mail is not linked (EmailAccountExists, see auth-google.ts):
 * the person signs in with the e-mail and password instead.
 */
async function findOrCreateGoogleUser(account: GoogleAccount): Promise<SignedInUser> {
  const findByGoogle = () => env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE google_id = ?`).bind(account.sub).first<UserRow>();
  const byGoogle = await findByGoogle();
  if (byGoogle) return toSignedIn(byGoogle);
  const byEmail = await env.DB.prepare("SELECT 1 AS x FROM users WHERE email = ?").bind(account.email).first();
  if (byEmail) throw new EmailAccountExists();
  const user: SignedInUser = { id: crypto.randomUUID(), email: account.email, loginId: null, nickname: nicknameFrom(account.name), role: "user" };
  try {
    await env.DB.prepare("INSERT INTO users (id, email, google_id, nickname) VALUES (?, ?, ?, ?)")
      .bind(user.id, user.email, account.sub, user.nickname)
      .run();
  } catch (error) {
    // Two first sign-ins at the same moment: the other one made the user, so use it.
    if (/UNIQUE constraint failed: users\.google_id/.test(String(error))) {
      const made = await findByGoogle();
      if (made) return toSignedIn(made);
    }
    // An e-mail account was made with this address in between.
    if (/UNIQUE constraint failed: users\.email/.test(String(error))) throw new EmailAccountExists();
    throw error;
  }
  return user;
}

const toSignedIn = (row: UserRow): SignedInUser => ({ id: row.id, email: row.email, loginId: row.login_id, nickname: row.nickname, role: row.role });
