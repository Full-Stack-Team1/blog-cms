// 유저 시나리오 C (박상현, #486): 회원 탈퇴(C19)·피드 숨기기 저장(C8)·블로그 꾸미기 반영(C15)·오른쪽 클릭 금지 플러그인(C16).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { WITHDRAW_CONFIRM, WithdrawBody, withdrawStatements } from "../src/routes/account-delete-schema";
import { FEED_HIDDEN_MAX, FeedHiddenBody } from "../src/routes/blog-settings-schema";
import { readContentShare, readSidebarLayout } from "../src/routes/blog-profile-schema";

const ID = "11111111-2222-3333-4444-555555555555";

describe("회원 탈퇴 (C19)", () => {
  it("확인 문구가 그대로일 때만 받는다", () => {
    expect(parseInput(WithdrawBody, { confirm: WITHDRAW_CONFIRM })).toEqual({ confirm: WITHDRAW_CONFIRM });
    expect(() => parseInput(WithdrawBody, { confirm: "탈퇴" })).toThrow(ApiError);
    expect(() => parseInput(WithdrawBody, {})).toThrow(ApiError);
  });

  it("users 행은 맨 마지막에 지우고, 남의 글에 단 댓글은 지우지 않고 '삭제된 댓글'로 남긴다", () => {
    const list = withdrawStatements(new Set(["post_likes", "bookmarks"]));
    expect(list.at(-1)).toBe("DELETE FROM users WHERE id = ?1");
    expect(list.some((s) => s.startsWith("UPDATE comments SET text = ''"))).toBe(true);
    expect(list.some((s) => s.startsWith("DELETE FROM comments"))).toBe(false);
    expect(list).toContain("DELETE FROM post_likes WHERE user_id = ?1");
    // blog's issue 댓글은 답글이 없어 자리를 남기지 않고 지운다.
    expect(list).toContain("DELETE FROM site_issue_comments WHERE author_id = ?1");
    // 없는 표는 건너뛴다.
    expect(list.some((s) => s.includes("post_reads"))).toBe(false);
  });
});

describe("피드 숨기기 (C8)", () => {
  it("글·블로그 id 목록을 받고, 모양이 틀리거나 너무 많으면 400", () => {
    expect(parseInput(FeedHiddenBody, { posts: [ID], blogs: [] })).toEqual({ posts: [ID], blogs: [] });
    expect(() => parseInput(FeedHiddenBody, { posts: ["x"], blogs: [] })).toThrow(ApiError);
    expect(() => parseInput(FeedHiddenBody, { posts: Array(FEED_HIDDEN_MAX + 1).fill(ID), blogs: [] })).toThrow(ApiError);
  });
});

describe("블로그 꾸미기·플러그인 (C15·C16)", () => {
  it("저장한 사이드바 모듈·메뉴·나의 링크를 그대로, 저장 전이면 기본값", () => {
    const saved = JSON.stringify({ sidebarModules: ["프로필", "링크"], menu: ["홈"], links: [{ url: "https://example.com", name: "예시" }] });
    expect(readSidebarLayout(saved)).toEqual({ modules: ["프로필", "링크"], menu: ["홈"], links: [{ url: "https://example.com", name: "예시" }] });
    expect(readSidebarLayout(null).menu).toEqual(["홈", "태그", "방명록"]);
  });

  it("플러그인 '오른쪽 클릭 금지'를 켜면 글 화면에서 오른쪽 클릭을 막는다", () => {
    expect(readContentShare(JSON.stringify({ plugins: { rightclick: { on: true } } })).noRightClick).toBe(true);
    expect(readContentShare(null).noRightClick).toBe(false);
  });
});
