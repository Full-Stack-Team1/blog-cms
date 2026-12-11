// 이달의 블로그 운영자 선정(#430, button_action.md 10-2): PUT 본문 검사와 응답 모양.
import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { PutMonthlyPicksBody, toMonthlyPicks } from "../src/routes/admin-monthly-schema";

const parse = (body: unknown) => PutMonthlyPicksBody.safeParse(body);
const message = (body: unknown) => (parse(body).error as ZodError | undefined)?.issues[0]?.message;

describe("PUT /api/admin/monthly-blogs 본문", () => {
  it("달과 계정 id 목록(최대 8, 빈 목록은 선정 해제)을 받는다", () => {
    expect(parse({ month: "2026-12", userIds: ["u1", "u2"] }).success).toBe(true);
    expect(parse({ month: "2026-12", userIds: [] }).success).toBe(true);
  });

  it("달 모양·9개 이상·같은 계정 두 번·모르는 칸은 거절", () => {
    expect(message({ month: "2026-13", userIds: [] })).toBe("month는 YYYY-MM 모양으로 보내 주세요.");
    expect(message({ month: "2026-12", userIds: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] })).toBe("이달의 블로그는 8개까지 고를 수 있어요.");
    expect(message({ month: "2026-12", userIds: ["u1", "u1"] })).toBe("같은 계정을 두 번 고를 수 없어요.");
    expect(message({ month: "2026-12", userIds: ["a b"] })).toBe("회원 id가 올바르지 않습니다.");
    expect(parse({ month: "2026-12", userIds: [], extra: 1 }).success).toBe(false);
  });
});

describe("응답 모양", () => {
  it("고른 순서 그대로, 최대 수 8", () => {
    const rows = [
      { user_id: "u2", nickname: "둘", login_id: "two", title: null, post_count: 3 },
      { user_id: "u1", nickname: null, login_id: "one", title: "하나 블로그", post_count: 0 },
    ];
    expect(toMonthlyPicks("2026-12", rows)).toEqual({
      month: "2026-12",
      max: 8,
      picks: [
        { userId: "u2", nickname: "둘", loginId: "two", blogTitle: null, postCount: 3 },
        { userId: "u1", nickname: null, loginId: "one", blogTitle: "하나 블로그", postCount: 0 },
      ],
    });
  });
});
