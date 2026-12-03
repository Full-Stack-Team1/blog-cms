// 쓰기 요청 헤더 규칙: Idempotency-Key·If-Match 읽기, revision 충돌, 요청 지문 (button_action.md 0절).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseIdempotencyKey, parseIfMatch, requestHash, revisionConflict } from "../src/http/request-guards";

const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return { status: error.status, code: error.code, extra: error.extra };
    throw error;
  }
  throw new Error("오류가 나지 않았다");
};

describe("Idempotency-Key", () => {
  it("브라우저가 만든 UUID 키를 그대로 받는다", () => {
    expect(parseIdempotencyKey(" 3f2b8c1e-9d4a-4b7e-8f00-1a2b3c4d5e6f ")).toBe("3f2b8c1e-9d4a-4b7e-8f00-1a2b3c4d5e6f");
  });

  it("헤더가 없으면 428", () => {
    expect(errorOf(() => parseIdempotencyKey(undefined))).toMatchObject({ status: 428, code: "PRECONDITION_REQUIRED" });
    expect(errorOf(() => parseIdempotencyKey("   "))).toMatchObject({ status: 428, code: "PRECONDITION_REQUIRED" });
  });

  it("8자 미만·80자 초과·허용하지 않는 글자는 400", () => {
    for (const bad of ["short1", "a".repeat(81), "has space key", "키는영문만됩니다"]) {
      expect(errorOf(() => parseIdempotencyKey(bad))).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    }
    expect(parseIdempotencyKey("a".repeat(8))).toBe("a".repeat(8));
    expect(parseIdempotencyKey("a".repeat(80))).toBe("a".repeat(80));
  });
});

describe("If-Match", () => {
  it("숫자·따옴표·W/ 붙은 값을 revision 숫자로 읽는다", () => {
    expect(parseIfMatch("3")).toBe(3);
    expect(parseIfMatch('"12"')).toBe(12);
    expect(parseIfMatch('W/"7"')).toBe(7);
  });

  it("없으면 428, 0·음수·글자는 400", () => {
    expect(errorOf(() => parseIfMatch(undefined))).toMatchObject({ status: 428, code: "PRECONDITION_REQUIRED" });
    for (const bad of ["0", "-1", "abc", "1.5", "01"]) {
      expect(errorOf(() => parseIfMatch(bad))).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    }
  });

  it("revision 충돌은 409와 최신 revision을 함께 돌려준다", () => {
    const error = revisionConflict(5);
    expect(error).toMatchObject({ status: 409, code: "CONFLICT", extra: { latestRevision: 5 } });
  });
});

describe("요청 지문", () => {
  it("같은 메서드·주소·본문이면 같고, 하나라도 다르면 다르다", async () => {
    const base = await requestHash("put", "/api/posts/drafts/1", { title: "a" });
    expect(await requestHash("PUT", "/api/posts/drafts/1", { title: "a" })).toBe(base);
    expect(await requestHash("PUT", "/api/posts/drafts/1", { title: "b" })).not.toBe(base);
    expect(await requestHash("PUT", "/api/posts/drafts/2", { title: "a" })).not.toBe(base);
    expect(await requestHash("POST", "/api/posts/drafts/1", { title: "a" })).not.toBe(base);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });
});
