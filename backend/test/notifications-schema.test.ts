// 알림 목록 페이지 나누기·cursor·읽음 요청 검사 (button_action.md 8-9, 8-10).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { PAGE_SIZE, READ_IDS_MAX, ReadBody, decodeCursor, encodeCursor, toPage, type NotificationRow } from "../src/routes/notifications-schema";

const row = (i: number): NotificationRow => ({
  id: `n${String(i).padStart(3, "0")}`,
  kind: i % 2 ? "like" : "neighbor",
  actor_id: "hana",
  post_id: i % 2 ? "p1" : null,
  created_at: `2026-11-25T10:${String(59 - i).padStart(2, "0")}:00.000Z`,
  read: i % 3 === 0 ? 1 : 0,
});

describe("페이지 나누기", () => {
  it("한 장 + 1개를 받으면 한 장만 보이고 다음 위치(cursor)를 준다", () => {
    const rows = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => row(i));
    const page = toPage(rows);
    expect(page.items).toHaveLength(PAGE_SIZE);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: rows[PAGE_SIZE - 1].created_at, id: rows[PAGE_SIZE - 1].id });
  });

  it("한 장 이하면 다음 위치가 없다(마지막 장)", () => {
    expect(toPage(Array.from({ length: PAGE_SIZE }, (_, i) => row(i))).nextCursor).toBeNull();
    expect(toPage([])).toEqual({ items: [], nextCursor: null });
  });

  it("DB 줄을 화면 모양으로 바꾼다(읽음은 참·거짓, 이웃 알림은 글 없음)", () => {
    expect(toPage([row(0)]).items[0]).toEqual({ id: "n000", kind: "neighbor", actorId: "hana", postId: null, at: row(0).created_at, read: true });
    expect(toPage([row(1)]).items[0]).toMatchObject({ kind: "like", postId: "p1", read: false });
  });
});

describe("cursor", () => {
  it("만든 cursor를 그대로 되읽는다", () => {
    const cursor = { at: "2026-11-25T10:00:00.000Z", id: "abc" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it("없으면 첫 장, 깨진 값은 400", () => {
    expect(decodeCursor(undefined)).toBeNull();
    for (const bad of ["%%%", btoa("[1,2]"), btoa('{"at":"x"}'), btoa('["only-one"]')]) {
      try {
        decodeCursor(bad);
        throw new Error("오류가 나지 않았다");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).status).toBe(400);
      }
    }
  });
});

describe("읽음 요청", () => {
  it("ids를 빼면 전부, 넣으면 1개 이상 100개까지", () => {
    expect(ReadBody.safeParse({}).success).toBe(true);
    expect(ReadBody.safeParse({ ids: ["n1"] }).success).toBe(true);
    expect(ReadBody.safeParse({ ids: [] }).success).toBe(false);
    expect(ReadBody.safeParse({ ids: Array.from({ length: READ_IDS_MAX + 1 }, (_, i) => `n${i}`) }).success).toBe(false);
    expect(ReadBody.safeParse({ ids: ["n1"], all: true }).success).toBe(false);
  });
});
