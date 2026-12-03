// 공통 오류 처리: 어디서 던진 오류든 { error, code } 모양으로 응답한다.
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ApiError } from "./errors";
import { fail } from "./response";

/** 없는 /api 주소 */
export const apiNotFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, "NOT_FOUND", "없는 API 주소입니다."));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return fail(res, err.status, err.code, err.message, err.extra);
  }

  // express.json()이 던지는 오류
  if (err?.type === "entity.parse.failed") {
    return fail(res, 400, "INVALID_JSON", "요청 형식이 올바르지 않습니다.");
  }
  if (err?.type === "entity.too.large") {
    return fail(res, 413, "PAYLOAD_TOO_LARGE", "보낸 내용이 너무 큽니다.");
  }

  console.error(err);
  return fail(res, 500, "INTERNAL", "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
};
