// 함께 쓰는 카테고리(팀장 2026-12-16): 직접입력 이름과 운영자 삭제 사유 검사.
import { describe, expect, it } from "vitest";
import { CategoryAddBody, CategoryDeleteBody } from "../src/routes/shared-categories-schema";

describe("직접입력 이름", () => {
  it("앞뒤 공백을 지우고 겹친 공백을 하나로", () => {
    expect(CategoryAddBody.parse({ name: "  맛  집 " }).name).toBe("맛 집");
  });
  it("빈 이름·41자·발행 창이 쓰는 이름은 400", () => {
    for (const name of ["", "   ", "가".repeat(41), "카테고리 없음", " 직접입력 ", "기존 카테고리"]) {
      expect(CategoryAddBody.safeParse({ name }).success, name).toBe(false);
    }
    expect(CategoryAddBody.safeParse({ name: "가".repeat(40) }).success).toBe(true);
  });
});

describe("운영자 삭제", () => {
  it("사유가 없거나 비면 지울 수 없다", () => {
    expect(CategoryDeleteBody.safeParse({ name: "양식" }).success).toBe(false);
    expect(CategoryDeleteBody.safeParse({ name: "양식", reason: "  " }).success).toBe(false);
    expect(CategoryDeleteBody.safeParse({ name: "양식", reason: "가".repeat(101) }).success).toBe(false);
    expect(CategoryDeleteBody.parse({ name: "양식", reason: " 중복 " })).toEqual({ name: "양식", reason: "중복" });
  });
});
