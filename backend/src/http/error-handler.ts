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
  // 주소 칸(:id 등)의 잘못된 %(예: %E0%A4%A)는 Express(router)가 풀다가 status 400을 단 URIError로 던진다.
  // 사용자가 보낸 주소가 틀린 것이므로 500이 아니라 400. status가 없는 URIError(코드 안에서 난 것)는 그대로 500.
  if (err instanceof URIError && (err as URIError & { status?: number }).status === 400) {
    return fail(res, 400, "VALIDATION_FAILED", "주소를 확인해 주세요.");
  }

  console.error(err);
  return fail(res, 500, "INTERNAL", "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
};
