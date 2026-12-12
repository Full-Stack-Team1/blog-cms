// 검색 입력·페이지 (search-schema.ts).
import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "../src/http/cursor";
import { parseSearchQuery, SEARCH_PAGE_SIZE, SEARCH_Q_MAX, sortKeySql, toSearchPage, type SearchRow } from "../src/routes/search-schema";

const err = (f: () => unknown) => { try { f(); } catch (e) { return (e as { status: number }).status; } return 0; };

describe("검색 입력", () => {
  it("아무것도 없으면 최신순·전체", () => {
    expect(parseSearchQuery({})).toEqual({ q: null, topic: null, sort: "latest", cursor: null });
  });
  it("검색어·주제는 앞뒤 공백을 빼고, 빈 값은 없음", () => {
    expect(parseSearchQuery({ q: "  여행 ", topic: " ", sort: "popular" })).toMatchObject({ q: "여행", topic: null, sort: "popular" });
  });
  it(`검색어 ${SEARCH_Q_MAX}자까지, 넘으면 400`, () => {
    expect(parseSearchQuery({ q: "가".repeat(SEARCH_Q_MAX) }).q).toHaveLength(SEARCH_Q_MAX);
    expect(err(() => parseSearchQuery({ q: "가".repeat(SEARCH_Q_MAX + 1) }))).toBe(400);
  });
  it("두 번 보낸 q·이상한 sort·cursor는 400", () => {
    expect(err(() => parseSearchQuery({ q: ["a", "b"] }))).toBe(400);
    expect(err(() => parseSearchQuery({ sort: "old" }))).toBe(400);
    expect(err(() => parseSearchQuery({ cursor: "zz!" }))).toBe(400);
  });
  it("cursor는 받은 그대로 푼다", () => {
    expect(parseSearchQuery({ cursor: encodeCursor({ at: "k", id: "i" }) }).cursor).toEqual({ at: "k", id: "i" });
  });
});

describe("정렬 열쇠", () => {
  it("인기순은 ♡ 수를 자릿수 맞춰 글자 순서가 수 순서가 되게", () => {
    expect(sortKeySql("latest")).toBe("p.published_at");
    expect(sortKeySql("popular")).toContain("printf('%010d', like_count)");
  });
});

const row = (i: number): SearchRow => ({
  id: `p${i}`, slug: null, author_id: "u", nickname: "닉", login_id: "id", title: `제목${i}`, excerpt: "첫 줄", cover: i === 0 ? "m" : null,
  topic: "여행", like_count: i, published_at: "2026-12-09T00:00:00.000Z", sort_key: `k${i}`,
});

describe("검색 결과 페이지", () => {
  it("한 줄 모양", () => {
    expect(toSearchPage([row(0)]).items[0]).toEqual({
      id: "p0", author: { id: "u", nickname: "닉", loginId: "id" }, title: "제목0", excerpt: "첫 줄", coverUrl: "/api/media/m",
      publishedAt: "2026-12-09T00:00:00.000Z", slug: null, topic: "여행", likeCount: 0,
    });
  });
  it(`${SEARCH_PAGE_SIZE}개 넘으면 다음 위치는 마지막 줄의 정렬 열쇠`, () => {
    const rows = Array.from({ length: SEARCH_PAGE_SIZE + 1 }, (_, i) => row(i));
    const page = toSearchPage(rows);
    expect(page.items).toHaveLength(SEARCH_PAGE_SIZE);
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: `k${SEARCH_PAGE_SIZE - 1}`, id: `p${SEARCH_PAGE_SIZE - 1}` });
    expect(toSearchPage(rows.slice(0, SEARCH_PAGE_SIZE)).nextCursor).toBeNull();
  });
});
