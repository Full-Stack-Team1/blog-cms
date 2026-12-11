// 운영자 댓글 관리·금칙어(#436): 금칙어 목록 검사·찾기, 주소 값, 응답 모양.
import { describe, expect, it } from "vitest";
import { BannedWordsBody, findBanned, likePattern, parseKind, parseQuery, parseState, toAdminComment } from "../src/routes/moderation-schema";

describe("금칙어", () => {
  it("앞뒤 공백을 지우고 소문자로, 겹치면 하나만", () => {
    expect(BannedWordsBody.parse({ words: [" Spam ", "spam", "광고"] }).words).toEqual(["spam", "광고"]);
  });
  it("빈 말·31자·201개는 400", () => {
    expect(BannedWordsBody.safeParse({ words: [" "] }).success).toBe(false);
    expect(BannedWordsBody.safeParse({ words: ["가".repeat(31)] }).success).toBe(false);
    expect(BannedWordsBody.safeParse({ words: Array.from({ length: 201 }, (_, i) => `w${i}`) }).success).toBe(false);
  });
  it("대소문자를 가리지 않고 여러 칸에서 찾는다", () => {
    expect(findBanned(["spam", "광고"], ["제목", null, "무료 SPAM 이벤트"])).toBe("spam");
    expect(findBanned(["광고"], ["깨끗한 글"])).toBeNull();
    expect(findBanned([], ["spam"])).toBeNull();
  });
});

describe("댓글 관리 주소", () => {
  it("kind·state·q", () => {
    expect(parseKind("guestbook")).toBe("guestbook");
    expect(() => parseKind("review")).toThrow("kind는 comment나 guestbook으로 보내 주세요.");
    expect(parseState(undefined)).toBe("live");
    expect(() => parseState("all")).toThrow();
    expect(parseQuery("  hi ")).toBe("hi");
    expect(() => parseQuery("가".repeat(51))).toThrow();
    expect(likePattern("50%_\\")).toBe("%50\\%\\_\\\\%");
  });
  it("응답 모양: 지운 사람은 지운 글에만", () => {
    const row = { id: "c", text: "t", created_at: "a", user_id: "u", author_nickname: null, author_login: "one", target_id: "p", target_name: "글", deleted_at: null, deleted_by_nickname: "x", deleted_by_login: null };
    expect(toAdminComment("comment", row)).toEqual({ id: "c", kind: "comment", text: "t", createdAt: "a", authorId: "u", authorName: "one", targetId: "p", targetName: "글", deletedAt: null, deletedByName: null });
    expect(toAdminComment("comment", { ...row, deleted_at: "d" }).deletedByName).toBe("x");
  });
});
