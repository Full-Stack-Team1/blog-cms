// 로그인 미들웨어 (공동작업규칙 4절 "인증·권한 확인", button_action.md 0절 "로그인").
// Reads the JWT cookie; when it is valid, puts the user id in res.locals.userId.
// The role inside the JWT is not used: it may be up to 7 days old, so permissions read users.role (requireAdmin, #252).
// When it is missing or wrong, it puts nothing and lets the request go on: APIs that need a user answer 401 through
// requireUser (http/auth.ts). Ids and roles in the request body or address are never used to decide who is asking.
import type { RequestHandler } from "express";
import { env } from "cloudflare:workers";
import { SECRET_MIN_LENGTH, sessionFromCookie, usableSecret } from "./auth-jwt";

// Not every checkout has JWT_SECRET in its generated Env type yet, so it is read as an unknown binding.
const configuredSecret = () => usableSecret((env as unknown as Record<string, unknown>).JWT_SECRET);

/** The signing key from `wrangler secret` (production) or /.dev.vars (local). Signup and login fail loudly without it. */
export function jwtSecret(): string {
  const secret = configuredSecret();
  if (secret === null) {
    throw new Error(`JWT_SECRET must be set to at least ${SECRET_MIN_LENGTH} characters (/.dev.vars or wrangler secret)`);
  }
  return secret;
}

let warnedMissingSecret = false;

export const readLogin: RequestHandler = async (req, res, next) => {
  const secret = configuredSecret();
  // Without a key no cookie can be trusted, but other APIs must keep working, so the request goes on signed out.
  if (secret === null && !warnedMissingSecret && req.get("cookie")) {
    warnedMissingSecret = true;
    console.warn(`JWT_SECRET is not set (at least ${SECRET_MIN_LENGTH} characters); session cookies are ignored`);
  }
  const user = await sessionFromCookie(req.get("cookie"), secret);
  if (user) {
    res.locals.userId = user.userId;
  }
  next();
};
