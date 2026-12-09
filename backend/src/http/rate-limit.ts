// 요청 입구 ③ 요청 수 제한(429). 1분 창에서 개수를 센다(한도는 /wrangler.jsonc의 ratelimits).
// 로그인 미들웨어가 res.locals.userId를 넣으면 사용자별로, 없으면 접속 IP별로 센다.
import type { RequestHandler } from "express";
import { env } from "cloudflare:workers";
import { ApiError } from "./errors";

export const rateLimit: RequestHandler = async (req, res, next) => {
  const userId: string | undefined = res.locals.userId;
  const key = userId ? `user:${userId}` : `ip:${req.get("cf-connecting-ip") ?? req.ip ?? "unknown"}`;

  const { success } = await env.API_RATE_LIMITER.limit({ key });
  if (success) return next();
  return next(new ApiError(429, "TOO_MANY_REQUESTS", "요청이 많습니다. 1분 후 다시 시도해 주세요."));
};
