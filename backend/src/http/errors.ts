// API 오류. 던지면 공통 오류 처리(error-handler.ts)가 { error, code } 모양으로 응답한다.
// 사용 예: throw new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");

export type ErrorCode =
  | "VALIDATION_FAILED" // 400 입력값 검증 실패
  | "INVALID_JSON" // 400 본문이 JSON이 아님
  | "UNAUTHORIZED" // 401 로그인 필요
  | "FORBIDDEN" // 403 권한 없음
  | "CROSS_ORIGIN" // 403 다른 출처에서 온 요청
  | "NOT_FOUND" // 404 없음(남의 비공개 글 포함)
  | "CONFLICT" // 409 충돌(revision 불일치·같은 키 다른 내용 등)
  | "PAYLOAD_TOO_LARGE" // 413 본문이 너무 큼
  | "PRECONDITION_REQUIRED" // 428 Idempotency-Key·If-Match 헤더 없음
  | "TOO_MANY_REQUESTS" // 429 요청 수 초과
  | "INTERNAL"; // 500 서버 오류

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
