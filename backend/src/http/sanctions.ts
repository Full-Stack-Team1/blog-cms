// 차단·활동정지·운영 단계 읽기 (#477). 규칙과 모양은 routes/sanctions-schema.ts, 여기는 D1에서 읽는 것만.
import type { Response } from "express";
import type { Sanction, StaffLevel } from "@api/users";
import { clearedSessionCookie } from "../routes/auth-jwt";
import { type SanctionRow, liveSanction, sanctionError, staffLevel } from "../routes/sanctions-schema";
import { ApiError } from "./errors";
import { requireUser } from "./auth";

type Db = Pick<D1Database, "prepare">;

/** 지금 걸려 있는 제재. 기간이 지난 행은 없는 것으로 본다(Cron 없이 읽을 때 거른다). */
export async function sanctionOf(db: Db, userId: string): Promise<Sanction | null> {
  const row = await db.prepare("SELECT kind, reason, days, until FROM user_sanctions WHERE user_id = ?").bind(userId).first<SanctionRow>();
  return liveSanction(row, Date.now());
}

/**
 * 활동정지(또는 차단) 회원이 글 발행·글 고치기·댓글·방명록을 쓰면 403 SUSPENDED(차단이면 BANNED). 쪽지(1:1 메시지)와
 * 임시저장은 막지 않는다: 쪽지는 팀장 결정, 임시저장은 남에게 보이지 않는다.
 */
export async function refuseSanctioned(db: Db, userId: string): Promise<void> {
  const s = await sanctionOf(db, userId);
  if (s) throw sanctionError(s);
}

/** 운영 단계(운영자·매니저·일반). 계정이 없으면 null. */
export async function staffOf(db: Db, userId: string): Promise<StaffLevel | null> {
  const row = await db
    .prepare("SELECT role, EXISTS (SELECT 1 FROM user_managers m WHERE m.user_id = users.id) AS is_manager FROM users WHERE id = ?")
    .bind(userId)
    .first<{ role: string; is_manager: number }>();
  return row ? staffLevel(row.role, row.is_manager) : null;
}

/** 운영자나 매니저일 때 { id, level }. 로그아웃·지운 계정은 401(쿠키도 지움), 일반 회원은 403. */
export async function requireStaff(res: Response, db: Db): Promise<{ id: string; level: Exclude<StaffLevel, "user"> }> {
  const id = requireUser(res);
  const level = await staffOf(db, id);
  if (level === null) {
    res.append("Set-Cookie", clearedSessionCookie());
    throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  }
  if (level === "user") throw new ApiError(403, "FORBIDDEN", "운영자나 매니저만 할 수 있어요.");
  return { id, level };
}
