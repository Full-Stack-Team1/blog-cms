// 로그인 미들웨어 (공동작업규칙 4절 "인증·권한 확인", button_action.md 0절 "로그인").
// Reads the JWT cookie; when it is valid, puts the user id in res.locals.userId.
// The role inside the JWT is not used: it may be up to 7 days old, so permissions read users.role (requireAdmin, #252).
// When it is missing or wrong, it puts nothing and lets the request go on: APIs that need a user answer 401 through
// requireUser (http/auth.ts). Ids and roles in the request body or address are never used to decide who is asking.
import type { RequestHandler } from "express";
import { env } from "cloudflare:workers";
import { SECRET_MIN_LENGTH, clearedSessionCookie, sessionFromCookie, usableSecret } from "./auth-jwt";
import { sanctionOf } from "../http/sanctions";
import { sanctionError } from "./sanctions-schema";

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
    // 차단 (#477): 이미 로그인해 있던 사람도 다음 요청부터 로그아웃된다(쿠키를 지우고 403 BANNED + 사유·기간).
    // 로그인·회원가입·로그아웃은 그대로 보낸다(로그인은 auth.ts가 차단을 따로 확인한다).
    if (!/^\/(auth|session)(\/|$)/.test(req.path)) {
      const sanction = await sanctionOf(env.DB, user.userId);
      if (sanction?.kind === "ban") {
        res.append("Set-Cookie", clearedSessionCookie());
        throw sanctionError(sanction);
      }
    }
    res.locals.userId = user.userId;
  }
  next();
};
