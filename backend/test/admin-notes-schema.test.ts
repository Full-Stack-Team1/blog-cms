// 운영자 쪽지 입력 검사 (api/admin-notes.ts).
import { describe, expect, it } from "vitest";
import { SendNoteBody, parseNotesQuery, toOperatorNote } from "../src/routes/admin-notes-schema";

describe("SendNoteBody", () => {
  it("제목·내용을 다듬고 같은 받는 사람은 한 번만", () => {
    expect(SendNoteBody.parse({ title: " 공지 ", body: "내용", userIds: ["u1", "u2", "u1"] })).toEqual({ title: "공지", body: "내용", userIds: ["u1", "u2"] });
  });
  it("빈 제목·빈 내용·받는 사람 없음·긴 제목·이상한 id는 거절", () => {
    expect(SendNoteBody.safeParse({ title: " ", body: "a", userIds: ["u1"] }).success).toBe(false);
    expect(SendNoteBody.safeParse({ title: "a", body: "", userIds: ["u1"] }).success).toBe(false);
    expect(SendNoteBody.safeParse({ title: "a", body: "b", userIds: [] }).success).toBe(false);
    expect(SendNoteBody.safeParse({ title: "a".repeat(101), body: "b", userIds: ["u1"] }).success).toBe(false);
    expect(SendNoteBody.safeParse({ title: "a", body: "b", userIds: ["u 1"] }).success).toBe(false);
    expect(SendNoteBody.safeParse({ title: "a", body: "b", userIds: ["u1"], extra: 1 }).success).toBe(false);
  });
});

describe("parseNotesQuery", () => {
  it("userId는 없거나 회원 id 모양", () => {
    expect(parseNotesQuery({})).toBeUndefined();
    expect(parseNotesQuery({ userId: "u1" })).toBe("u1");
    expect(() => parseNotesQuery({ userId: ["a", "b"] })).toThrow();
    expect(() => parseNotesQuery({ userId: "a b" })).toThrow();
  });
});

describe("toOperatorNote", () => {
  it("readAt은 회원별로 물었을 때만", () => {
    const base = { id: "n1", title: "t", body: "b", sender_name: "운영자", recipient_count: 3, created_at: "2026-12-10T00:00:00.000Z" };
    expect(toOperatorNote(base)).not.toHaveProperty("readAt");
    expect(toOperatorNote({ ...base, read_at: null }).readAt).toBeNull();
  });
});
