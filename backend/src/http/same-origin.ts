// 요청 입구 ① 같은 출처 확인(403).
// Origin 헤더가 있으면 서버 주소와 같아야 한다. 로컬 개발용 다른 주소는 ALLOWED_ORIGINS(쉼표 구분)에 넣는다.
import type { RequestHandler } from "express";
import { env } from "cloudflare:workers";
import { ApiError } from "./errors";

export const sameOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (!origin) return next();

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return next(new ApiError(403, "CROSS_ORIGIN", "허용되지 않은 요청입니다."));
  }

  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (originHost === req.get("host") || allowed.includes(origin)) return next();
  return next(new ApiError(403, "CROSS_ORIGIN", "허용되지 않은 요청입니다."));
};
