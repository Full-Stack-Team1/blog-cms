// 글 휴지통 (약관 제9조, 민성 님 유저 시나리오 A 글 삭제와 휴지통): 30일 보관 뒤 완전 삭제.
import { describe, expect, it } from "vitest";
import { TRASH_DAYS, purgeAtOf, purgeBefore } from "../src/routes/post-trash-schema";

describe("글 휴지통", () => {
  it("약관대로 30일 보관", () => {
    expect(TRASH_DAYS).toBe(30);
  });
  it("완전 삭제되는 때 = 지운 때 + 30일", () => {
    expect(purgeAtOf("2026-12-12T07:00:00.000Z")).toBe("2027-01-11T07:00:00.000Z");
  });
  it("1시간 작업은 30일 전보다 먼저 지운 글만 지운다", () => {
    expect(purgeBefore("2027-01-11T07:00:00.000Z")).toBe("2026-12-12T07:00:00.000Z");
  });
});
