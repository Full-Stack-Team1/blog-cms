// 회원 차단·활동정지·권한 단계 (#477, 팀장 2026-12-12). 입력 검사·응답 모양·권한 규칙만 두고 Workers를 가져오지 않아 단위 테스트한다.
// 단계: 운영자(users.role = 'admin') · 매니저(user_managers에 행) · 일반. 운영자는 차단·활동정지·해제·권한부여를 모두,
// 매니저는 사용자 관리에서 활동정지·해제만 한다(운영자·매니저에게는 못 한다). 일반 회원은 아무것도 못 한다.
import { z } from "zod";
import type { Sanction, SanctionKind, StaffLevel } from "@api/users";
import { ApiError } from "../http/errors";

export const REASON_MAX = 200;
export const DAYS_MAX = 3650;
const DAY_MS = 24 * 60 * 60 * 1000;

/** PUT /api/admin/users/:id/sanction body. days null = 영구. */
export const SanctionBody = z.strictObject({
  kind: z.enum(["ban", "suspend"], { message: "종류(kind)는 ban 또는 suspend로 보내 주세요." }),
  days: z
    .number({ message: "기간(days)은 1 이상의 숫자이거나 영구(null)로 보내 주세요." })
    .int({ message: "기간(days)은 정수로 보내 주세요." })
    .min(1, { message: "기간은 1일 이상이어야 해요." })
    .max(DAYS_MAX, { message: `기간은 ${DAYS_MAX}일까지 정할 수 있어요.` })
    .nullable(),
  reason: z
    .string({ message: "사유(reason)를 적어 주세요." })
    .trim()
    .min(1, { message: "사유를 적어 주세요." })
    .max(REASON_MAX, { message: `사유는 ${REASON_MAX}자까지 쓸 수 있어요.` }),
});
export type SanctionInput = z.infer<typeof SanctionBody>;

/** 끝나는 시각: 영구는 null, 아니면 지금 + days일 (ISO, strftime('%Y-%m-%dT%H:%M:%fZ')와 같은 글자 모양이라 글자로 비교된다). */
export function sanctionUntil(days: number | null, now: number): string | null {
  return days === null ? null : new Date(now + days * DAY_MS).toISOString();
}

export interface SanctionRow {
  kind: SanctionKind;
  reason: string;
  days: number | null;
  until: string | null;
}

/** 아직 살아 있는 제재만(until이 지났으면 없는 것과 같다). */
export function liveSanction(row: SanctionRow | null | undefined, now: number): Sanction | null {
  if (!row || !row.kind) return null;
  if (row.until !== null && Date.parse(row.until) <= now) return null;
  return { kind: row.kind, reason: row.reason, days: row.days, until: row.until };
}

export const BANNED_MESSAGE = "차단된 유저입니다.";
export const SUSPENDED_MESSAGE = "활동정지 유저입니다.";

/** 403 BANNED / SUSPENDED. 화면은 reason·days·until로 "사유 : … / 기간 : n일"을 보여 준다. */
export function sanctionError(s: Sanction): ApiError {
  return new ApiError(403, s.kind === "ban" ? "BANNED" : "SUSPENDED", s.kind === "ban" ? BANNED_MESSAGE : SUSPENDED_MESSAGE, {
    reason: s.reason,
    days: s.days,
    until: s.until,
  });
}

/** 운영 단계: users.role과 user_managers 행으로. */
export function staffLevel(role: string | null | undefined, isManager: number | boolean | null | undefined): StaffLevel {
  if (role === "admin") return "admin";
  return isManager ? "manager" : "user";
}

const forbidden = (message: string) => new ApiError(403, "FORBIDDEN", message);

/**
 * 차단·활동정지 걸기 규칙. me = 하는 사람 단계, target = 받는 사람 단계.
 * 자기 자신은 안 되고, 운영자에게는 아무도 못 건다(운영자를 먼저 일반으로 내린 뒤). 매니저는 활동정지만, 일반 회원에게만.
 */
export function checkCanSanction(me: StaffLevel, target: StaffLevel, kind: SanctionKind, self: boolean): void {
  if (me === "user") throw forbidden("운영자나 매니저만 할 수 있어요.");
  if (self) throw new ApiError(400, "VALIDATION_FAILED", "나 자신은 차단하거나 정지할 수 없어요.");
  if (target === "admin") throw forbidden("운영자는 차단하거나 정지할 수 없어요. 먼저 권한을 일반으로 바꿔 주세요.");
  if (me === "manager") {
    if (kind === "ban") throw forbidden("매니저는 활동정지만 할 수 있어요.");
    if (target === "manager") throw forbidden("매니저는 다른 매니저를 정지할 수 없어요.");
  }
}

/** 해제 규칙: 매니저는 활동정지만 풀 수 있다(차단 해제는 운영자만). */
export function checkCanRelease(me: StaffLevel, kind: SanctionKind | null): void {
  if (me === "user") throw forbidden("운영자나 매니저만 할 수 있어요.");
  if (me === "manager" && kind === "ban") throw forbidden("차단 해제는 운영자만 할 수 있어요.");
}
