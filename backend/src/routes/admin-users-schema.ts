// 관리자 회원 목록·역할 바꾸기 입력 검사와 응답 모양 (명세 (2)-선택1 관리자 페이지, button_action.md 8-3, #252).
// No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { AdminUser, AdminUserPage, SanctionKind, StaffLevel, UserRole } from "@api/users";
import { ApiError } from "../http/errors";
import { SEARCH_MAX } from "./posts-schema";
import { liveSanction, staffLevel } from "./sanctions-schema";

/** Members on one page of GET /api/admin/users. */
export const ADMIN_USERS_PAGE_SIZE = 20;

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

export const userNotFound = () => new ApiError(404, "NOT_FOUND", "회원을 찾을 수 없어요.");
export const cannotDemoteSelf = () => new ApiError(400, "VALIDATION_FAILED", "내 관리자 권한은 내가 해제할 수 없어요.");
export const lastAdmin = () => new ApiError(409, "CONFLICT", "관리자가 한 명뿐이라 해제할 수 없어요.");

/** One query value. Express gives an array for ?q=a&q=b, which this list does not take. */
function oneValue(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw invalid(`${name}는 한 번만 보내 주세요.`);
  return value;
}

export interface AdminUsersQuery {
  /** Trimmed; undefined when empty (every member). */
  q: string | undefined;
  page: number;
}

/** GET /api/admin/users?q=&page= — the same q limit and page rule as 글 관리 (GET /api/manage/posts). */
export function parseAdminUsersQuery(query: Record<string, unknown>): AdminUsersQuery {
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  const q = oneValue(query.q, "검색어(q)")?.trim();
  if (q !== undefined && q.length > SEARCH_MAX) throw invalid(`검색어는 ${SEARCH_MAX}자까지 쓸 수 있어요.`);
  return { q: q === undefined || q === "" ? undefined : q, page: Number(pageText) };
}

/** A member id in the address: the [A-Za-z0-9_-]{1,64} shape users.id has (0010). */
export function parseAdminUserId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw invalid("회원 id가 올바르지 않습니다.");
  return value;
}

export const ROLES = ["user", "manager", "admin"] as const satisfies readonly StaffLevel[];

/** PATCH /api/admin/users/:id body — 권한부여 (#477): 운영자 admin · 매니저 manager · 일반 user. */
export const PatchAdminUserBody = z.strictObject({
  role: z.enum(ROLES, { message: "역할(role)은 user, manager, admin 중 하나로 보내 주세요." }),
});

/** The columns this API reads: users plus 매니저 여부와 제재 (#477). Use with ADMIN_USER_FROM. */
export const ADMIN_USER_COLUMNS =
  "u.id, u.login_id, u.nickname, u.email, u.role, u.created_at, (m.user_id IS NOT NULL) AS is_manager, s.kind AS s_kind, s.reason AS s_reason, s.days AS s_days, s.until AS s_until";
export const ADMIN_USER_FROM = "users u LEFT JOIN user_managers m ON m.user_id = u.id LEFT JOIN user_sanctions s ON s.user_id = u.id";

export interface AdminUserRow {
  id: string;
  login_id: string | null;
  nickname: string | null;
  email: string;
  role: UserRole;
  created_at: string;
  is_manager?: number | null;
  s_kind?: SanctionKind | null;
  s_reason?: string | null;
  s_days?: number | null;
  s_until?: string | null;
}

export function toAdminUser(row: AdminUserRow, now: number = Date.now()): AdminUser {
  const sanction = row.s_kind
    ? liveSanction({ kind: row.s_kind, reason: row.s_reason ?? "", days: row.s_days ?? null, until: row.s_until ?? null }, now)
    : null;
  return {
    id: row.id,
    loginId: row.login_id,
    nickname: row.nickname,
    email: row.email,
    role: row.role,
    staff: staffLevel(row.role, row.is_manager),
    sanction,
    createdAt: row.created_at,
  };
}

export function toAdminUserPage(rows: AdminUserRow[], total: number, page: number, now: number = Date.now()): AdminUserPage {
  return { items: rows.map((r) => toAdminUser(r, now)), total, page, pageSize: ADMIN_USERS_PAGE_SIZE };
}
