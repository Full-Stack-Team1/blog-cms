// 관리자 회원 목록·역할 바꾸기 입력 경계와 응답 모양 (#252).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  ADMIN_USERS_PAGE_SIZE,
  PatchAdminUserBody,
  cannotDemoteSelf,
  lastAdmin,
  parseAdminUserId,
  parseAdminUsersQuery,
  toAdminUser,
  toAdminUserPage,
  userNotFound,
  type AdminUserRow,
} from "../src/routes/admin-users-schema";

const fails = (run: () => unknown, status: number, message?: string) => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(status);
    if (message !== undefined) expect((error as ApiError).message).toBe(message);
    return;
  }
  throw new Error("expected an ApiError");
};

describe("parseAdminUsersQuery", () => {
  it("defaults to page 1 and every member", () => {
    expect(parseAdminUsersQuery({})).toEqual({ q: undefined, page: 1 });
  });

  it("trims q and treats blank as no search", () => {
    expect(parseAdminUsersQuery({ q: "  kim  " }).q).toBe("kim");
    expect(parseAdminUsersQuery({ q: "   " }).q).toBeUndefined();
    expect(parseAdminUsersQuery({ q: "" }).q).toBeUndefined();
  });

  it("takes q up to 100 characters", () => {
    expect(parseAdminUsersQuery({ q: "a".repeat(100) }).q).toHaveLength(100);
    fails(() => parseAdminUsersQuery({ q: "a".repeat(101) }), 400, "검색어는 100자까지 쓸 수 있어요.");
  });

  it("refuses q or page sent twice", () => {
    fails(() => parseAdminUsersQuery({ q: ["a", "b"] }), 400, "검색어(q)는 한 번만 보내 주세요.");
    fails(() => parseAdminUsersQuery({ page: ["1", "2"] }), 400, "페이지(page)는 한 번만 보내 주세요.");
  });

  it("takes pages from 1", () => {
    expect(parseAdminUsersQuery({ page: "3" }).page).toBe(3);
    for (const page of ["0", "-1", "abc", "1.5", "", "01", "1234567"]) {
      fails(() => parseAdminUsersQuery({ page }), 400, "페이지(page)는 1 이상의 숫자로 보내 주세요.");
    }
  });
});

describe("parseAdminUserId", () => {
  it("takes the users.id shape only", () => {
    expect(parseAdminUserId("abc-DEF_123")).toBe("abc-DEF_123");
    for (const id of ["", "a b", "a/b", "가", "x".repeat(65)]) fails(() => parseAdminUserId(id), 400, "회원 id가 올바르지 않습니다.");
  });
});

describe("PatchAdminUserBody", () => {
  it("takes user, manager or admin (#477 권한부여)", () => {
    expect(parseInput(PatchAdminUserBody, { role: "admin" })).toEqual({ role: "admin" });
    expect(parseInput(PatchAdminUserBody, { role: "manager" })).toEqual({ role: "manager" });
    expect(parseInput(PatchAdminUserBody, { role: "user" })).toEqual({ role: "user" });
  });

  it("refuses other roles, a missing role and unknown boxes", () => {
    for (const body of [{ role: "owner" }, { role: "ADMIN" }, { role: 1 }, {}, { role: "user", id: "x" }]) {
      fails(() => parseInput(PatchAdminUserBody, body), 400, "입력값을 확인해 주세요.");
    }
  });
});

describe("errors", () => {
  it("answers with the words in button_action.md", () => {
    expect([userNotFound().status, userNotFound().message]).toEqual([404, "회원을 찾을 수 없어요."]);
    expect([cannotDemoteSelf().status, cannotDemoteSelf().message]).toEqual([400, "내 관리자 권한은 내가 해제할 수 없어요."]);
    expect([lastAdmin().status, lastAdmin().code, lastAdmin().message]).toEqual([409, "CONFLICT", "관리자가 한 명뿐이라 해제할 수 없어요."]);
  });
});

describe("toAdminUser / toAdminUserPage", () => {
  const row: AdminUserRow = {
    id: "u1",
    login_id: null,
    nickname: null,
    email: "old@test.local",
    role: "user",
    created_at: "2026-12-01T00:00:00.000Z",
  };

  it("keeps null loginId and nickname of old accounts and never shows other columns", () => {
    expect(toAdminUser({ ...row, password_hash: "$2b$07$x" } as AdminUserRow)).toEqual({
      id: "u1",
      loginId: null,
      nickname: null,
      email: "old@test.local",
      role: "user",
      staff: "user",
      sanction: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
  });

  it("shows 매니저 and a live sanction, and hides one whose time is over (#477)", () => {
    const now = Date.parse("2026-12-12T00:00:00.000Z");
    const live = { ...row, is_manager: 1, s_kind: "suspend" as const, s_reason: "도배", s_days: 3, s_until: "2026-12-14T00:00:00.000Z" };
    expect(toAdminUser(live, now)).toMatchObject({ staff: "manager", sanction: { kind: "suspend", reason: "도배", days: 3, until: "2026-12-14T00:00:00.000Z" } });
    expect(toAdminUser({ ...live, s_until: "2026-12-11T00:00:00.000Z" }, now).sanction).toBeNull();
    expect(toAdminUser({ ...row, s_kind: "ban", s_reason: "사기", s_days: null, s_until: null }, now).sanction).toEqual({ kind: "ban", reason: "사기", days: null, until: null });
    expect(toAdminUser({ ...row, role: "admin", is_manager: 1 }, now).staff).toBe("admin");
  });

  it("puts total, page and the page size beside the items", () => {
    expect(toAdminUserPage([row], 41, 3)).toEqual({ items: [toAdminUser(row)], total: 41, page: 3, pageSize: ADMIN_USERS_PAGE_SIZE });
    expect(ADMIN_USERS_PAGE_SIZE).toBe(20);
  });
});
