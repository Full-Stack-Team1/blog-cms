// 이웃 목록 입력 검사·페이지 나누기·그룹 이름 (button_action.md 8-7, 8-15).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import {
  GROUP_NAME_MAX, GroupBody, PAGE_SIZE, decodeCursor, encodeCursor, parseDirection, parseUserId, refuseUntilUsers, toPage, type NeighborRow,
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

  it("cursor 왕복과 깨진 cursor 400", () => {
    expect(decodeCursor(encodeCursor({ at: "t", id: "u" }))).toEqual({ at: "t", id: "u" });
    expect(statusOf(() => decodeCursor("%%%"))).toBe(400);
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
