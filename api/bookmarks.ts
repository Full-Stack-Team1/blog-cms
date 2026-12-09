// 책갈피(북마크) (button_action.md 8-14). Types only.
import type { PostVisibility } from "./posts";

/** PUT /api/bookmarks/:postId and DELETE /api/bookmarks/:postId (Idempotency-Key needed, no body) → data. */
export interface BookmarkState {
  bookmarked: boolean;
}

/** The post as the 북마크 cards show it (like the feed: first lines and the cover, not the whole body). */
export interface BookmarkedPost {
  id: string;
  author: { id: string; nickname: string | null; loginId: string | null };
  title: string;
  /** The first 150 characters of the post's plain text. */
  excerpt: string;
  /** /api/media/<id> of the cover photo, or null. */
  coverUrl: string | null;
  visibility: PostVisibility;
  publishedAt: string;
}

/**
 * GET /api/bookmarks?cursor= → data: BookmarkItem[] (20 a page, newest bookmark first) and nextCursor.
 * Posts I may no longer read (made private by someone else, trashed, deleted) are left out.
 */
export interface BookmarkItem {
  postId: string;
  /** When I bookmarked it (ISO 8601 UTC). */
  bookmarkedAt: string;
  post: BookmarkedPost;
}
