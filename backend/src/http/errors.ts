// API 오류. 던지면 공통 오류 처리(error-handler.ts)가 { error, code } 모양으로 응답한다.
// 사용 예: throw new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");

// The list of codes is shared with the front in /api/common.ts.
import type { ErrorCode } from "@api/common";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    /** 응답에 함께 보낼 값(예: 409의 { latestRevision }) */
    readonly extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
