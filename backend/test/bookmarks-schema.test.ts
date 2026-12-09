// 책갈피(북마크) 목록 응답 (bookmarks-schema.ts).
import { describe, expect, it } from "vitest";
import { decodeCursor } from "../src/http/cursor";
import { BOOKMARK_PAGE_SIZE, toBookmarkPage, type BookmarkRow } from "../src/routes/bookmarks-schema";

const row = (i: number, cover: string | null = null): BookmarkRow => ({
  post_id: `p${i}`, bookmarked_at: `2026-12-09T00:00:${String(59 - i).padStart(2, "0")}.000Z`, author_id: "u1", nickname: "닉", login_id: "id1",
  title: `제목${i}`, excerpt: "첫 줄", cover, visibility: "public", published_at: "2026-12-01T00:00:00.000Z",
});

describe("북마크 목록", () => {
  it("한 줄 모양: 글 정보와 대표 사진 주소", () => {
    expect(toBookmarkPage([row(1, "m1")])).toEqual({
      items: [{
        postId: "p1", bookmarkedAt: row(1).bookmarked_at,
        post: { id: "p1", author: { id: "u1", nickname: "닉", loginId: "id1" }, title: "제목1", excerpt: "첫 줄", coverUrl: "/api/media/m1", visibility: "public", publishedAt: "2026-12-01T00:00:00.000Z" },
      }],
      nextCursor: null,
    });
  });

  it(`${BOOKMARK_PAGE_SIZE}개 넘게 오면 ${BOOKMARK_PAGE_SIZE}개만, 다음 위치는 마지막 줄`, () => {
    const rows = Array.from({ length: BOOKMARK_PAGE_SIZE + 1 }, (_, i) => row(i));
    const page = toBookmarkPage(rows);
    expect(page.items).toHaveLength(BOOKMARK_PAGE_SIZE);
    const last = rows[BOOKMARK_PAGE_SIZE - 1];
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: last.bookmarked_at, id: last.post_id });
  });

  it(`딱 ${BOOKMARK_PAGE_SIZE}개면 다음 없음`, () => {
    expect(toBookmarkPage(Array.from({ length: BOOKMARK_PAGE_SIZE }, (_, i) => row(i))).nextCursor).toBeNull();
  });
});
