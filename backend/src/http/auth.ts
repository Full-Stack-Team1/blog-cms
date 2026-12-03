// The signed-in user of this request. The login middleware (feat/backend-auth-*) puts the id in res.locals.userId
// (공동작업규칙 4절 "인증·권한 확인"); every API reads it through here instead of repeating the check.
import type { Response } from "express";
import { ApiError } from "./errors";

/** The signed-in user's id, or 401 when nobody is signed in. */
export function requireUser(res: Response): string {
  const userId: unknown = res.locals.userId;
  if (typeof userId !== "string" || userId === "") throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return userId;
}
