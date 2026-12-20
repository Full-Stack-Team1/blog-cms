// 댓글 관리·휴지통 입력 검사·응답 모양 (#266).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  MANAGE_COMMENT_IDS_MAX,
  ManageCommentIdsBody,
  parseManageCommentsQuery,
  toManageComment,
  type ManageCommentRow,
} from "../src/routes/manage-comments-schema";

const status = (fn: () => unknown): number | "ok" => {
  try {
    fn();
    return "ok";
  } catch (error) {
    return error instanceof ApiError ? error.status : -1;
  }
};

describe("목록 입력(trash·view·q·page)", () => {
  it("아무것도 없으면 관리 · 전체 · 1쪽", () => {
    expect(parseManageCommentsQuery({})).toEqual({ trash: false, view: "all", q: undefined, page: 1 });
  });

  it("trash는 true·false만, view는 all·comment·reply·opinion만", () => {
    expect(parseManageCommentsQuery({ trash: "true", view: "reply" })).toMatchObject({ trash: true, view: "reply" });
    expect(parseManageCommentsQuery({ trash: "false", view: "comment" })).toMatchObject({ trash: false, view: "comment" });
    expect(parseManageCommentsQuery({ view: "opinion" }).view).toBe("opinion");
    for (const trash of ["1", "TRUE", "", "yes"]) expect(status(() => parseManageCommentsQuery({ trash }))).toBe(400);
    for (const view of ["pinned", "cheer", "ALL", ""]) expect(status(() => parseManageCommentsQuery({ view }))).toBe(400);
    expect(status(() => parseManageCommentsQuery({ trash: ["true", "false"] }))).toBe(400);
  });

  it("page는 1 이상 숫자", () => {
    expect(parseManageCommentsQuery({ page: "3" }).page).toBe(3);
    for (const page of ["0", "-1", "1.5", "abc", "01", "1234567"]) expect(status(() => parseManageCommentsQuery({ page }))).toBe(400);
  });

  it("q는 앞뒤 공백을 지우고 100자까지(이모지 1자), 빈 칸은 검색 안 함", () => {
    expect(parseManageCommentsQuery({ q: "  감사  " }).q).toBe("감사");
    expect(parseManageCommentsQuery({ q: "   " }).q).toBeUndefined();
    expect(parseManageCommentsQuery({ q: "가".repeat(100) }).q).toHaveLength(100);
    expect(parseManageCommentsQuery({ q: "😀".repeat(100) }).q).toBe("😀".repeat(100));
    expect(status(() => parseManageCommentsQuery({ q: "가".repeat(101) }))).toBe(400);
  });
});

describe("ids 본문", () => {
  it("1~100개, 같은 id는 한 번", () => {
    expect(parseInput(ManageCommentIdsBody, { ids: ["a", "a", "b"] })).toEqual({ ids: ["a", "b"] });
    expect(parseInput(ManageCommentIdsBody, { ids: Array.from({ length: MANAGE_COMMENT_IDS_MAX }, (_, i) => `c${i}`) }).ids).toHaveLength(100);
    expect(status(() => parseInput(ManageCommentIdsBody, { ids: [] }))).toBe(400);
    expect(status(() => parseInput(ManageCommentIdsBody, { ids: Array.from({ length: 101 }, (_, i) => `c${i}`) }))).toBe(400);
  });

  it("id 모양이 아니거나 다른 칸이 있으면 400", () => {
    for (const body of [{ ids: ["a b"] }, { ids: ["x".repeat(65)] }, { ids: [1] }, { ids: "a" }, {}, { ids: ["a"], all: true }]) {
      expect(status(() => parseInput(ManageCommentIdsBody, body))).toBe(400);
    }
  });
});

describe("줄 → 응답", () => {
  const row: ManageCommentRow = {
    id: "c1", post_id: "p1", post_title: "글", parent_id: null, user_id: "u1", nickname: null,
    text: "안녕", created_at: "2026-12-10T01:00:00.000Z", deleted_at: null, reply_count: 2, quote: null,
  };

  it("첫 댓글은 replyCount 그대로, 답글은 0", () => {
    expect(toManageComment(row)).toEqual({
      id: "c1", postId: "p1", postTitle: "글", parentId: null, userId: "u1", nickname: null,
      text: "안녕", at: "2026-12-10T01:00:00.000Z", deletedAt: null, replyCount: 2, quote: null,
    });
    expect(toManageComment({ ...row, parent_id: "c0", reply_count: 5, deleted_at: "2026-12-10T02:00:00.000Z" })).toMatchObject({
      parentId: "c0", replyCount: 0, deletedAt: "2026-12-10T02:00:00.000Z",
    });
  });
});
