// 차단·활동정지·권한 단계 규칙 (#477).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  BANNED_MESSAGE, SUSPENDED_MESSAGE, SanctionBody, checkCanRelease, checkCanSanction, liveSanction, sanctionError, sanctionUntil, staffLevel,
} from "../src/routes/sanctions-schema";

function errorOf(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("did not throw");
}

describe("SanctionBody", () => {
  it("takes ban or suspend, 1~3650 days or null(영구), and a trimmed reason", () => {
    expect(parseInput(SanctionBody, { kind: "ban", days: 7, reason: "  욕설  " })).toEqual({ kind: "ban", days: 7, reason: "욕설" });
    expect(parseInput(SanctionBody, { kind: "suspend", days: null, reason: "도배" })).toEqual({ kind: "suspend", days: null, reason: "도배" });
  });

  it("refuses 0 days, a fraction, too many days, an empty or too long reason, other kinds and extra boxes", () => {
    for (const body of [
      { kind: "ban", days: 0, reason: "x" },
      { kind: "ban", days: 1.5, reason: "x" },
      { kind: "ban", days: 3651, reason: "x" },
      { kind: "ban", days: "7", reason: "x" },
      { kind: "ban", days: 7, reason: "   " },
      { kind: "ban", days: 7, reason: "가".repeat(201) },
      { kind: "kick", days: 7, reason: "x" },
      { kind: "ban", reason: "x" },
      { kind: "ban", days: 7, reason: "x", userId: "u" },
    ]) {
      expect(errorOf(() => parseInput(SanctionBody, body)).status).toBe(400);
    }
  });
});

describe("sanctionUntil / liveSanction", () => {
  const now = Date.parse("2026-12-12T00:00:00.000Z");
  it("adds the days, or null for 영구", () => {
    expect(sanctionUntil(3, now)).toBe("2026-12-15T00:00:00.000Z");
    expect(sanctionUntil(null, now)).toBeNull();
  });
  it("drops a sanction whose time is over", () => {
    expect(liveSanction({ kind: "ban", reason: "r", days: 1, until: "2026-12-12T00:00:00.000Z" }, now)).toBeNull();
    expect(liveSanction({ kind: "ban", reason: "r", days: 1, until: "2026-12-12T00:00:01.000Z" }, now)).toMatchObject({ kind: "ban" });
    expect(liveSanction({ kind: "suspend", reason: "r", days: null, until: null }, now)).toMatchObject({ kind: "suspend", days: null });
    expect(liveSanction(null, now)).toBeNull();
  });
});

describe("sanctionError", () => {
  it("answers 403 BANNED or SUSPENDED with the reason and period", () => {
    const ban = sanctionError({ kind: "ban", reason: "사기", days: 7, until: "2026-12-19T00:00:00.000Z" });
    expect([ban.status, ban.code, ban.message, ban.extra]).toEqual([403, "BANNED", BANNED_MESSAGE, { reason: "사기", days: 7, until: "2026-12-19T00:00:00.000Z" }]);
    const sus = sanctionError({ kind: "suspend", reason: "도배", days: null, until: null });
    expect([sus.code, sus.message, sus.extra]).toEqual(["SUSPENDED", SUSPENDED_MESSAGE, { reason: "도배", days: null, until: null }]);
  });
});

describe("staffLevel", () => {
  it("admin from users.role, manager from user_managers, otherwise user", () => {
    expect(staffLevel("admin", 0)).toBe("admin");
    expect(staffLevel("admin", 1)).toBe("admin");
    expect(staffLevel("user", 1)).toBe("manager");
    expect(staffLevel("user", 0)).toBe("user");
    expect(staffLevel("user", null)).toBe("user");
  });
});

describe("checkCanSanction / checkCanRelease (운영자 = 넷 다, 매니저 = 활동정지·해제, 일반 = 없음)", () => {
  it("운영자는 일반·매니저에게 차단·활동정지를 건다", () => {
    for (const target of ["user", "manager"] as const) for (const kind of ["ban", "suspend"] as const) expect(() => checkCanSanction("admin", target, kind, false)).not.toThrow();
  });
  it("아무도 운영자에게는 못 걸고, 자기 자신에게도 못 건다", () => {
    expect(errorOf(() => checkCanSanction("admin", "admin", "ban", false)).status).toBe(403);
    expect(errorOf(() => checkCanSanction("admin", "user", "ban", true)).status).toBe(400);
  });
  it("매니저는 일반 회원 활동정지만", () => {
    expect(() => checkCanSanction("manager", "user", "suspend", false)).not.toThrow();
    expect(errorOf(() => checkCanSanction("manager", "user", "ban", false)).message).toBe("매니저는 활동정지만 할 수 있어요.");
    expect(errorOf(() => checkCanSanction("manager", "manager", "suspend", false)).status).toBe(403);
  });
  it("일반 회원은 아무것도 못 한다", () => {
    expect(errorOf(() => checkCanSanction("user", "user", "suspend", false)).status).toBe(403);
    expect(errorOf(() => checkCanRelease("user", "suspend")).status).toBe(403);
  });
  it("해제: 운영자는 둘 다, 매니저는 활동정지만", () => {
    expect(() => checkCanRelease("admin", "ban")).not.toThrow();
    expect(() => checkCanRelease("manager", "suspend")).not.toThrow();
    expect(() => checkCanRelease("manager", null)).not.toThrow();
    expect(errorOf(() => checkCanRelease("manager", "ban")).message).toBe("차단 해제는 운영자만 할 수 있어요.");
  });
});
