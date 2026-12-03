// 모든 API 응답 모양을 여기서 만든다.
// 성공: { data, revision?, nextCursor? }   실패: { error: "한국어 문구", code: "NOT_FOUND", ...extra }
// 프론트는 실패 시 error 문구를 그대로 화면에 띄운다.
import type { Response } from "express";
import type { ErrorCode } from "./errors";

export interface OkOptions {
  /** 글처럼 동시 수정을 막는 대상이면 현재 revision */
  revision?: number;
  /** 목록 다음 페이지 위치(없으면 null) */
  nextCursor?: string | null;
  /** 기본 200. 새로 만들었으면 201 */
  status?: number;
}

/** The success body; saveOnce() stores the same body so a repeated request gets an identical answer. */
export function okBody<T>(data: T, options: OkOptions = {}) {
  const body: { data: T; revision?: number; nextCursor?: string | null } = { data };
  if (options.revision !== undefined) body.revision = options.revision;
  if (options.nextCursor !== undefined) body.nextCursor = options.nextCursor;
  return body;
}

export function ok<T>(res: Response, data: T, options: OkOptions = {}) {
  return res.status(options.status ?? 200).json(okBody(data, options));
}

export function fail(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>,
) {
  return res.status(status).json({ error: message, code, ...extra });
}
