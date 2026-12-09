// The signed-in user of this request. The login middleware (feat/backend-auth-*) puts the id in res.locals.userId
// (공동작업규칙 4절 "인증·권한 확인"); every API reads it through here instead of repeating the check.
import type { Response } from "express";
import { clearedSessionCookie } from "../routes/auth-jwt";
import { ApiError } from "./errors";

/** The signed-in user's id, or null when nobody is signed in (or the value is not a usable id). */
export function optionalUser(res: Response): string | null {
  const userId: unknown = res.locals.userId;
  return typeof userId === "string" && userId !== "" ? userId : null;
}

/** The signed-in user's id, or 401 when nobody is signed in. */
export function requireUser(res: Response): string {
  const userId = optionalUser(res);
  if (userId === null) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return userId;
}

/** Only what requireAdmin needs from D1, so a test can hand in a small stand-in. Routes pass env.DB. */
export type RoleReader = Pick<D1Database, "prepare">;

/**
 * The signed-in user's id when that user is an admin (#131, 명세 (2)-필수2). The role is read from the users table,
 * never from the role inside the JWT: the JWT keeps the role it was signed with for up to 7 days, so a user taken off admin
 * would still pass (same reason as GET /api/me, #105). Not signed in, or a valid JWT whose row is gone (deleted
 * account) → 401, and the deleted account's cookie is cleared like GET /api/me does; signed in but not an admin → 403.
 */
export async function requireAdmin(res: Response, db: RoleReader): Promise<string> {
  const userId = requireUser(res);
  const row = await db.prepare("SELECT role FROM users WHERE id = ?").bind(userId).first<{ role: string }>();
  if (!row) {
    res.append("Set-Cookie", clearedSessionCookie());
    throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  }
  if (row.role !== "admin") throw new ApiError(403, "FORBIDDEN", "관리자만 할 수 있어요.");
  return userId;
}
