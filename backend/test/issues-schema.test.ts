// blog's issue 게시판(#433): 글·댓글 본문 검사, 응답 모양.
import { describe, expect, it } from "vitest";
import { IssueBody, IssueCommentBody, parseIssueId, parsePage, toIssueDetail, toIssueSummary } from "../src/routes/issues-schema";

const message = (schema: typeof IssueBody | typeof IssueCommentBody, body: unknown) => schema.safeParse(body).error?.issues[0]?.message;

describe("글 본문", () => {
  it("앞뒤 공백을 지우고 받는다", () => {
    expect(IssueBody.parse({ title: "  새 기능  ", body: "줄1\n줄2 ", commentsAllowed: false })).toEqual({ title: "새 기능", body: "줄1\n줄2", commentsAllowed: false, pinned: false });
  });
  it("빈 제목·긴 제목·댓글 허용 빠짐·모르는 칸은 거절", () => {
    expect(message(IssueBody, { title: "  ", body: "b", commentsAllowed: true })).toBe("제목을 적어 주세요.");
    expect(message(IssueBody, { title: "가".repeat(101), body: "b", commentsAllowed: true })).toBe("제목은 100자까지 쓸 수 있어요.");
    expect(message(IssueBody, { title: "t", body: "b" })).toBe("댓글 허용(commentsAllowed)은 true나 false로 보내 주세요.");
    expect(IssueBody.parse({ title: "t", body: "b", commentsAllowed: true, pinned: true }).pinned).toBe(true);
    expect(IssueBody.safeParse({ title: "t", body: "b", commentsAllowed: true, extra: 1 }).success).toBe(false);
  });
  it("댓글은 1~1000자", () => {
    expect(message(IssueCommentBody, { body: "" })).toBe("댓글을 적어 주세요.");
    expect(message(IssueCommentBody, { body: "가".repeat(1001) })).toBe("댓글은 1000자까지 쓸 수 있어요.");
  });
});

describe("주소·페이지", () => {
  it("이상한 id는 404, 페이지는 1 이상", () => {
    expect(() => parseIssueId("../x")).toThrow("글을 찾을 수 없어요.");
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("3")).toBe(3);
    expect(() => parsePage("0")).toThrow();
  });
});

describe("응답 모양", () => {
  it("목록 줄과 글(내 댓글 표시)", () => {
    const row = { id: "i1", title: "t", comments_allowed: 0, pinned: 1, created_at: "a", updated_at: "b", comment_count: 2 };
    expect(toIssueSummary(row)).toEqual({ id: "i1", title: "t", commentsAllowed: false, pinned: true, commentCount: 2, createdAt: "a", updatedAt: "b" });
    const detail = toIssueDetail({ id: "i1", title: "t", body: "본문", comments_allowed: 1, pinned: 0, created_at: "a", updated_at: "a" }, [
      { id: "c1", author_id: "u1", nickname: null, login_id: "one", body: "좋아요", created_at: "c" },
    ], "u1");
    expect(detail.comments).toEqual([{ id: "c1", authorId: "u1", authorName: "one", body: "좋아요", createdAt: "c", mine: true }]);
    expect(detail.commentsAllowed).toBe(true);
  });
});
