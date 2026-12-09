// 공통 도우미: 로그인 사용자 꺼내기(optionalUser·requireUser), 관리자 확인(requireAdmin), 다음 페이지 위치(cursor).
import type { Response } from "express";
import { describe, expect, it } from "vitest";
import { type RoleReader, optionalUser, requireAdmin, requireUser } from "../src/http/auth";
import { cursorParam, decodeCursor, encodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";
import { clearedSessionCookie } from "../src/routes/auth-jwt";

const statusOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};
/** A stand-in for Express's res: what the login middleware put in locals, and the headers the code appended. */
const resWith = (userId: unknown, role?: string) => {
  const appended: [string, string][] = [];
  const res = { locals: { userId, role }, append: (name: string, value: string) => appended.push([name, value]) };
  return Object.assign(res as unknown as Response, { appended });
};
const statusOfAsync = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};
/** A stand-in for env.DB: the users table as id → role, and the ids that were looked up. */
const usersDb = (roles: Record<string, string>) => {
  const asked: unknown[] = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...values: unknown[]) => ({
        first: async () => {
          expect(sql).toBe("SELECT role FROM users WHERE id = ?");
          asked.push(...values);
          const role = roles[String(values[0])];
          return role === undefined ? null : { role };
        },
      }),
    }),
  } as unknown as RoleReader;
  return { db, asked };
};

describe("optionalUser", () => {
  it("로그인했으면 id, 아니면 null(401을 내지 않음)", () => {
    expect(optionalUser(resWith("u1"))).toBe("u1");
    for (const none of [undefined, null, "", 0, 42, { id: "u1" }]) expect(optionalUser(resWith(none))).toBeNull();
  });
});

describe("requireUser", () => {
  it("로그인 미들웨어가 넣은 id를 돌려준다", () => {
    expect(requireUser(resWith("u1"))).toBe("u1");
  });

  it("없거나 빈 값·문자가 아닌 값이면 401", () => {
    for (const bad of [undefined, null, "", 0, { id: "u1" }]) expect(statusOf(() => requireUser(resWith(bad)))).toBe(401);
  });
});

describe("requireAdmin", () => {
  // A new stand-in for every test, so ids one test looked up never show in another test's `asked`.
  const roles = { boss: "admin", hana: "user", demoted: "user" };

  it("비로그인은 DB를 읽지 않고 401", async () => {
    const { db, asked } = usersDb(roles);
    for (const none of [undefined, "", 0]) expect(await statusOfAsync(requireAdmin(resWith(none), db))).toBe(401);
    expect(asked).toEqual([]);
  });

  it("DB 역할이 user면 403, admin이면 그 id", async () => {
    const { db, asked } = usersDb(roles);
    expect(await statusOfAsync(requireAdmin(resWith("hana", "user"), db))).toBe(403);
    await expect(requireAdmin(resWith("hana"), db)).rejects.toMatchObject({ code: "FORBIDDEN", message: "관리자만 할 수 있어요." });
    expect(await requireAdmin(resWith("boss", "admin"), db)).toBe("boss");
    expect(asked).toEqual(["hana", "hana", "boss"]);
  });

  it("JWT 역할은 admin이어도 DB가 user면 403(관리자에서 내린 뒤 7일 동안의 옛 JWT)", async () => {
    const { db } = usersDb(roles);
    expect(await statusOfAsync(requireAdmin(resWith("demoted", "admin"), db))).toBe(403);
  });

  it("JWT는 맞는데 사용자 행이 없으면(지워진 계정) 401과 함께 GET /api/me처럼 쿠키를 지운다", async () => {
    const { db } = usersDb(roles);
    const res = resWith("gone", "admin");
    expect(await statusOfAsync(requireAdmin(res, db))).toBe(401);
    expect(res.appended).toEqual([["Set-Cookie", clearedSessionCookie()]]);
  });

  it("관리자·일반 사용자·비로그인은 쿠키를 건드리지 않는다", async () => {
    const { db } = usersDb(roles);
    for (const res of [resWith("boss"), resWith("hana"), resWith(undefined)]) {
      await requireAdmin(res, db).catch(() => undefined);
      expect(res.appended).toEqual([]);
    }
  });
});

describe("cursor", () => {
  it("만든 값을 그대로 되읽는다(한글 id 포함)", () => {
    for (const cursor of [{ at: "2026-11-25T10:00:00.000Z", id: "n001" }, { at: "2026-12-02T00:00:00.000Z", id: "하나-블로그" }]) {
      expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    }
  });

  it("주소에 그대로 넣을 수 있게 + / = 를 쓰지 않는다", () => {
    // These bytes make plain base64 produce + and / (">>>?" → "Pj4+Pw==").
    for (const id of [">>>?", "???>", "~~~~", "ÿÿÿ"]) {
      const text = encodeCursor({ at: "t", id });
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeCursor(text)).toEqual({ at: "t", id });
    }
  });

  it("없으면 첫 장, 서버가 만들지 않은 값은 400", () => {
    expect(decodeCursor(undefined)).toBeNull();
    expect(decodeCursor("")).toBeNull();
    for (const bad of ["%%%", "a b", btoa("[1,2]"), btoa('{"at":"x"}'), btoa('["only-one"]'), "____"]) {
      expect(statusOf(() => decodeCursor(bad))).toBe(400);
    }
  });

  it("?cursor=가 두 번 오면(배열) 400", () => {
    expect(cursorParam(undefined)).toBeNull();
    expect(statusOf(() => cursorParam(["a", "b"]))).toBe(400);
  });
});
