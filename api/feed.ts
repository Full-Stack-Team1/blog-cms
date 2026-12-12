// 블로그 홈 새 글 (button_action.md 8-2)과 회원 이름 보기. Types only.

/** Who a post or a neighbor is: the name the screens show. */
export interface PublicUser {
  id: string;
  nickname: string | null;
  loginId: string | null;
}

/** One public post of anybody, newest first. */
export interface FeedItem {
  id: string;
  author: PublicUser;
  title: string;
  /** The first 150 characters of the post's plain text. */
  excerpt: string;
  /** /api/media/<id> of the cover photo, or null. */
  coverUrl: string | null;
  publishedAt: string;
  /** The post's address word (0032, title + the first 8 characters of the id), so links can be /blog/p/<slug> (명세 (3)-필수2). Public posts only, so it is always given. */
  slug: string | null;
}

/** GET /api/feed → data: the newest public posts of every blog (30 at most). */
export interface FeedPage {
  items: FeedItem[];
}

/** GET /api/users/:id → data. 404 when there is no such member. */
export type PublicUserProfile = PublicUser;
