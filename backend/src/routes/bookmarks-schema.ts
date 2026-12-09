// 책갈피(북마크) answers (button_action.md 8-14). No Workers imports, so it is unit-tested.
import type { BookmarkItem } from "@api/bookmarks";
import type { PostVisibility } from "@api/posts";
import { encodeCursor } from "../http/cursor";

/** Bookmarks per page of ☰ 북마크. */
export const BOOKMARK_PAGE_SIZE = 20;
/** Characters of the post's text the card shows. */
export const BOOKMARK_EXCERPT = 150;

export interface BookmarkRow {
  post_id: string;
  bookmarked_at: string;
  author_id: string;
  nickname: string | null;
  login_id: string | null;
  title: string;
  excerpt: string;
  cover: string | null;
  visibility: PostVisibility;
  published_at: string;
}

/** Rows newest first, fetched one past the page (that extra row only tells whether there is a next page). */
export function toBookmarkPage(rows: BookmarkRow[]): { items: BookmarkItem[]; nextCursor: string | null } {
  const page = rows.slice(0, BOOKMARK_PAGE_SIZE);
  const items = page.map((row) => ({
    postId: row.post_id,
    bookmarkedAt: row.bookmarked_at,
    post: {
      id: row.post_id,
      author: { id: row.author_id, nickname: row.nickname, loginId: row.login_id },
      title: row.title,
      excerpt: row.excerpt,
      coverUrl: row.cover ? `/api/media/${row.cover}` : null,
      visibility: row.visibility,
      publishedAt: row.published_at,
    },
  }));
  const last = page.at(-1);
  const nextCursor = rows.length > BOOKMARK_PAGE_SIZE && last ? encodeCursor({ at: last.bookmarked_at, id: last.post_id }) : null;
  return { items, nextCursor };
}
