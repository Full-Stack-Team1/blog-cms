// 공통 도우미: 로그인 사용자 꺼내기(requireUser), 다음 페이지 위치(cursor).
import type { Response } from "express";
import { describe, expect, it } from "vitest";
import { requireUser } from "../src/http/auth";
import { cursorParam, decodeCursor, encodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";

const statusOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};
const resWith = (userId: unknown) => ({ locals: { userId } }) as unknown as Response;

describe("requireUser", () => {
  it("로그인 미들웨어가 넣은 id를 돌려준다", () => {
    expect(requireUser(resWith("u1"))).toBe("u1");
  });

  it("없거나 빈 값·문자가 아닌 값이면 401", () => {
    for (const bad of [undefined, null, "", 0, { id: "u1" }]) expect(statusOf(() => requireUser(resWith(bad)))).toBe(401);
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
