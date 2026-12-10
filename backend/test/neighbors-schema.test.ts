// 이웃 목록 입력 검사·페이지 나누기·그룹 이름 (button_action.md 8-7, 8-15).
import { describe, expect, it } from "vitest";
import { decodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  GROUP_NAME_MAX, GroupBody, GroupMoveBody, PAGE_SIZE, parseDirection, parseGroupId, parseUserId, refuseUntilUsers, toPage, type NeighborRow,
} from "../src/routes/neighbors-schema";

const statusOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};

const row = (i: number, mutual = 0): NeighborRow => ({
  other_id: `user${String(i).padStart(3, "0")}`,
  created_at: `2026-11-25T09:${String(59 - (i % 60)).padStart(2, "0")}:00.000Z`,
  group_id: null,
  mutual,
});

describe("목록 입력", () => {
  it("direction은 out(기본)·in만", () => {
    expect(parseDirection(undefined)).toBe("out");
    expect(parseDirection("in")).toBe("in");
    expect(statusOf(() => parseDirection("both"))).toBe(400);
  });

  it("이름 검색·이름순은 사용자 정보가 생길 때까지 400, 이웃추가순은 된다", () => {
    expect(statusOf(() => refuseUntilUsers({ q: "하나" }))).toBe(400);
    expect(statusOf(() => refuseUntilUsers({ sort: "name" }))).toBe(400);
    expect(statusOf(() => refuseUntilUsers({ sort: "added" }))).toBe(0);
    expect(statusOf(() => refuseUntilUsers({}))).toBe(0);
  });

  it("주소의 사용자 id는 영문·숫자·-·_ 1~64자", () => {
    expect(parseUserId("hana")).toBe("hana");
    expect(parseUserId("3f2b8c1e-9d4a")).toBe("3f2b8c1e-9d4a");
    for (const bad of ["", "a".repeat(65), "../x", "하나"]) expect(statusOf(() => parseUserId(bad))).toBe(400);
  });
});

describe("페이지 나누기", () => {
  it("한 장 + 1개면 다음 위치를 주고, 서로이웃은 참·거짓으로", () => {
    const rows = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => row(i, i % 2));
    const page = toPage(rows);
    expect(page.items).toHaveLength(PAGE_SIZE);
    expect(page.items[1]).toEqual({ userId: "user001", mutual: true, addedAt: rows[1].created_at, groupId: null });
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: rows[PAGE_SIZE - 1].created_at, id: rows[PAGE_SIZE - 1].other_id });
  });

  it("한 장 이하면 마지막 장", () => {
    expect(toPage([row(0)]).nextCursor).toBeNull();
  });
});

describe("그룹 이름", () => {
  it("앞뒤 공백을 빼고 1~20자", () => {
    expect(GroupBody.parse({ name: "  친구  " })).toEqual({ name: "친구" });
    expect(GroupBody.safeParse({ name: "   " }).success).toBe(false);
    expect(GroupBody.safeParse({ name: "가".repeat(GROUP_NAME_MAX + 1) }).success).toBe(false);
    expect(GroupBody.safeParse({ name: "a", color: "red" }).success).toBe(false);
  });
});

describe("그룹 이름 문구 (리뷰 #55 의견 2)", () => {
  it("21자·빈 이름·글자가 아닌 값의 문구는 한국어, 20자는 통과", () => {
    expect(parseInput(GroupBody, { name: "가".repeat(GROUP_NAME_MAX) })).toEqual({ name: "가".repeat(GROUP_NAME_MAX) });
    for (const body of [{ name: "가".repeat(GROUP_NAME_MAX + 1) }, { name: "  " }, { name: 3 }]) {
      try {
        parseInput(GroupBody, body);
        throw new Error("오류가 나지 않았다");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        for (const f of (error as ApiError).extra?.fields as { message: string }[]) expect(f.message).toMatch(/[가-힣]/);
      }
    }
    try {
      parseInput(GroupBody, { name: "가".repeat(GROUP_NAME_MAX + 1) });
    } catch (error) {
      expect(((error as ApiError).extra?.fields as { message: string }[])[0].message).toBe(`그룹 이름은 ${GROUP_NAME_MAX}자까지 쓸 수 있습니다.`);
    }
  });
});


describe("그룹 이동·그룹 id", () => {
  it("groupId는 id 글자 또는 null, 다른 칸·빈 값은 거절", () => {
    expect(GroupMoveBody.parse({ groupId: "0b6f0c1e-1234-4abc-9def-000000000000" })).toEqual({ groupId: "0b6f0c1e-1234-4abc-9def-000000000000" });
    expect(GroupMoveBody.parse({ groupId: null })).toEqual({ groupId: null });
    expect(GroupMoveBody.safeParse({}).success).toBe(false);
    expect(GroupMoveBody.safeParse({ groupId: "" }).success).toBe(false);
    expect(GroupMoveBody.safeParse({ groupId: "a b" }).success).toBe(false);
    expect(GroupMoveBody.safeParse({ groupId: null, name: "x" }).success).toBe(false);
  });
  it("주소의 그룹 id", () => {
    expect(parseGroupId("abc-123")).toBe("abc-123");
    expect(statusOf(() => parseGroupId("../x"))).toBe(400);
    expect(statusOf(() => parseGroupId(""))).toBe(400);
  });
});
