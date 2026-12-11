// 운영자 글 관리 입력 검사·응답 모양 (api/admin-posts.ts).
import { describe, expect, it } from "vitest";
import { TAB_SQL, kstTodayStart, parseAdminPostsQuery, toAdminPost, CancelSchedulesBody, cancelNote, parseScheduledQuery, toScheduledDetail } from "../src/routes/admin-posts-schema";

describe("parseAdminPostsQuery", () => {
  it("기본은 전체 탭 1쪽, 빈 검색어는 없음", () => {
    expect(parseAdminPostsQuery({})).toEqual({ tab: "all", q: undefined, page: 1 });
    expect(parseAdminPostsQuery({ tab: "locked", q: "  제주 ", page: "3" })).toEqual({ tab: "locked", q: "제주", page: 3 });
    expect(parseAdminPostsQuery({ q: "   " }).q).toBeUndefined();
  });
  it("모르는 탭·잘못된 쪽·여러 번 보낸 값은 400", () => {
    expect(() => parseAdminPostsQuery({ tab: "pending_review" })).toThrow();
    expect(() => parseAdminPostsQuery({ page: "0" })).toThrow();
    expect(() => parseAdminPostsQuery({ q: ["a", "b"] })).toThrow();
  });
});

describe("탭", () => {
  it("공개·이웃공개·비공개는 숨긴 글을 빼고, 숨긴 글은 따로", () => {
    expect(TAB_SQL.public).toContain("admin_locked = 0");
    expect(TAB_SQL.neighbor).toContain("'mutual'");
    expect(TAB_SQL.locked).toBe("p.admin_locked = 1");
  });
});

describe("toAdminPost", () => {
  it("줄을 응답 모양으로", () => {
    const post = toAdminPost({
      id: "p1", title: "제목", slug: "제목-p1", author_id: "u1", author_name: "성원", visibility: "private",
      admin_locked: 1, published_at: "2026-12-10T00:00:00.000Z", open_reports: 2,
    });
    expect(post).toEqual({ id: "p1", title: "제목", slug: "제목-p1", authorId: "u1", authorName: "성원", visibility: "private", adminLocked: true, publishedAt: "2026-12-10T00:00:00.000Z", openReports: 2 });
  });
});

describe("kstTodayStart", () => {
  it("한국 시각 오늘 0시(UTC 전날 15시)", () => {
    expect(kstTodayStart(new Date("2026-12-10T14:59:00.000Z"))).toBe("2026-12-09T15:00:00.000Z");
    expect(kstTodayStart(new Date("2026-12-10T15:00:00.000Z"))).toBe("2026-12-10T15:00:00.000Z");
  });
});

describe("예약 발행 취소 입력", () => {
  it("사유는 앞뒤 공백을 지우고 5자 이상, 같은 글은 한 번만", () => {
    expect(CancelSchedulesBody.parse({ ids: ["a", "a", "b"], reason: "  광고성 글이에요  " })).toEqual({ ids: ["a", "b"], reason: "광고성 글이에요" });
  });

  it("사유가 없거나 짧으면, 글을 고르지 않으면 막는다", () => {
    expect(CancelSchedulesBody.safeParse({ ids: ["a"], reason: "    " }).success).toBe(false);
    expect(CancelSchedulesBody.safeParse({ ids: ["a"], reason: "짧음" }).success).toBe(false);
    expect(CancelSchedulesBody.safeParse({ ids: [], reason: "운영정책 위반" }).success).toBe(false);
    expect(CancelSchedulesBody.safeParse({ ids: ["a/b"], reason: "운영정책 위반" }).success).toBe(false);
    expect(CancelSchedulesBody.safeParse({ ids: ["a"], reason: "가".repeat(501) }).success).toBe(false);
  });

  it("작성자 쪽지에 글 제목·한국 시각 예약 시각·사유를 적는다", () => {
    const note = cancelNote("주말 할인 안내", "2026-12-20T09:00:00.000Z", "광고·홍보 글은 올릴 수 없어요");
    expect(note.title).toBe("예약 발행이 운영자에 의해 취소되었어요");
    expect(note.body).toContain("「주말 할인 안내」(2026.12.20 18:00 예약)");
    expect(note.body).toContain("취소 사유: 광고·홍보 글은 올릴 수 없어요");
  });

  it("예약 목록 쪽 번호와 본문 읽기", () => {
    expect(parseScheduledQuery({})).toBe(1);
    expect(() => parseScheduledQuery({ page: "0" })).toThrow();
    const row = { id: "p1", title: "t", author_id: "u", author_name: null, visibility: "public" as const, category_name: null, publish_at: "x", updated_at: "y" };
    expect(toScheduledDetail({ ...row, content: '{"type":"doc","content":[]}' }).doc).toEqual({ type: "doc", content: [] });
    expect(toScheduledDetail({ ...row, content: "깨짐" }).doc).toEqual({ type: "doc", content: [] });
  });
});
