// 방명록 입력·답 (guestbook-schema.ts).
import { describe, expect, it } from "vitest";
import { GuestbookBody, ManageGuestbookIds, parseGuestbookId, parseManageQuery, toGuestbookEntry, toPage, type GuestbookRow } from "../src/routes/guestbook-schema";

const row = (id: string, at: string): GuestbookRow => ({ id, blog_id: "owner", user_id: "writer", nickname: "닉", login_id: "nick", text: "안녕", created_at: at, deleted_at: null });

describe("방명록 본문", () => {
  it("앞뒤 공백을 자르고 1~1000자", () => {
    expect(GuestbookBody.parse({ text: "  안녕  " }).text).toBe("안녕");
    expect(GuestbookBody.safeParse({ text: "   " }).success).toBe(false);
    expect(GuestbookBody.safeParse({ text: "가".repeat(1000) }).success).toBe(true);
    expect(GuestbookBody.safeParse({ text: "가".repeat(1001) }).success).toBe(false);
    expect(GuestbookBody.safeParse({ text: "a", x: 1 }).success).toBe(false);
  });
});

describe("관리 고르기", () => {
  it("1~100개, 같은 id는 한 번", () => {
    expect(ManageGuestbookIds.parse({ ids: ["a", "a", "b"] }).ids).toEqual(["a", "b"]);
    expect(ManageGuestbookIds.safeParse({ ids: [] }).success).toBe(false);
    expect(ManageGuestbookIds.safeParse({ ids: Array.from({ length: 101 }, (_, i) => `i${i}`) }).success).toBe(false);
    expect(ManageGuestbookIds.safeParse({ ids: ["a b"] }).success).toBe(false);
  });
  it("trash·q", () => {
    expect(parseManageQuery({ trash: "1", q: "  hi " })).toEqual({ trash: true, q: "hi" });
    expect(parseManageQuery({})).toEqual({ trash: false, q: null });
  });
  it("이상한 id는 404", () => {
    expect(() => parseGuestbookId("a/b")).toThrow();
  });
});

describe("답", () => {
  it("쓴 사람과 블로그 주인만 지울 수 있음", () => {
    expect(toGuestbookEntry(row("1", "t"), "writer").canDelete).toBe(true);
    expect(toGuestbookEntry(row("1", "t"), "owner").canDelete).toBe(true);
    expect(toGuestbookEntry(row("1", "t"), "other").canDelete).toBe(false);
    expect(toGuestbookEntry(row("1", "t"), null).canDelete).toBe(false);
  });
  it("21줄이면 다음 쪽 있음", () => {
    const rows = Array.from({ length: 21 }, (_, i) => row(`id${i}`, `2026-12-09T00:00:${String(59 - i).padStart(2, "0")}.000Z`));
    const page = toPage(rows, (r) => r.id);
    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).not.toBeNull();
    expect(toPage(rows.slice(0, 20), (r) => r.id).nextCursor).toBeNull();
  });
});
