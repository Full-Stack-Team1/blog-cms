// 로그인 미들웨어 (공동작업규칙 4절 "인증·권한 확인", button_action.md 0절 "로그인").
// Reads the JWT cookie; when it is valid, puts the user id in res.locals.userId (and the role in res.locals.role).
// When it is missing or wrong, it puts nothing and lets the request go on: APIs that need a user answer 401 through
// requireUser (http/auth.ts). Ids and roles in the request body or address are never used to decide who is asking.
import type { RequestHandler } from "express";
import { env } from "cloudflare:workers";
import { SECRET_MIN_LENGTH, SESSION_COOKIE, readCookie, verifySession } from "./auth-jwt";

/** The signing key from `wrangler secret` (production) or /.dev.vars (local). Read here so a missing key fails loudly. */
export function jwtSecret(): string {
  // Not every checkout has JWT_SECRET in its generated Env type yet, so it is read as an unknown binding.
  const secret: unknown = (env as unknown as Record<string, unknown>).JWT_SECRET;
  if (typeof secret !== "string" || secret.length < SECRET_MIN_LENGTH) {
    throw new Error(`JWT_SECRET must be set to at least ${SECRET_MIN_LENGTH} characters (/.dev.vars or wrangler secret)`);
  }
  return secret;
}

export const readLogin: RequestHandler = async (req, res, next) => {
  // Only a request that carries our cookie needs the key, so other cookies never touch it.
  const token = readCookie(req.get("cookie"), SESSION_COOKIE);
  if (!token) return next();
  const user = await verifySession(token, jwtSecret());
  if (user) {
    res.locals.userId = user.userId;
    res.locals.role = user.role;
  }
  next();
};
