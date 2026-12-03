// 입력 검증 공통 함수: 틀린 칸 목록(fields)과 한국어 문구.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";

const Body = z.strictObject({
  name: z.string().min(1).max(3),
  count: z.number().int().max(5),
  kind: z.enum(["a", "b"]),
  nick: z.string().max(2, "별명은 2자까지 쓸 수 있습니다."),
});

const failOf = (input: unknown) => {
  try {
    parseInput(Body, input);
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("오류가 나지 않았다");
};

describe("parseInput", () => {
  it("맞으면 값을 그대로 돌려준다", () => {
    expect(parseInput(Body, { name: "가", count: 1, kind: "a", nick: "" })).toEqual({ name: "가", count: 1, kind: "a", nick: "" });
  });

  it("틀리면 400 VALIDATION_FAILED와 칸마다 이유를 준다", () => {
    const error = failOf({ name: "abcd", count: 1.5, kind: "c", nick: "abc", extra: 1 });
    expect(error.status).toBe(400);
    expect(error.code).toBe("VALIDATION_FAILED");
    const fields = error.extra?.fields as { path: string; message: string }[];
    expect(fields.map((f) => f.path).sort()).toEqual(["", "count", "kind", "name", "nick"]);
  });

  it("직접 쓴 문구가 없어도 화면에 갈 문구는 영어가 아니다", () => {
    const fields = failOf({ name: "", count: 9, kind: "c", nick: "abc", extra: 1 }).extra?.fields as { path: string; message: string }[];
    for (const field of fields) expect(field.message).toMatch(/[가-힣]/);
    expect(fields.find((f) => f.path === "nick")?.message).toBe("별명은 2자까지 쓸 수 있습니다.");
  });
});
