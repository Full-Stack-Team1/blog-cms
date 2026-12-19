// 탐색·위 막대 검색 (button_action.md 8-9). Types only.
import type { FeedItem } from "./feed";

/**
 * latest: newest first. popular: most ♡ first (ties: newest first). accuracy: how closely q matches (the title is q, the title
 * starts with q, the title has q, a tag is q, only the text has q), ties newest first; without q it is the same as latest (#609).
 */
export type SearchSort = "latest" | "popular" | "accuracy";

/**
 * GET /api/search?q=&topic=&sort=&cursor= → data: SearchItem[] (20 a page) and nextCursor. Signed in only (like the feed).
 * Public, published posts whose 검색허용 is on. q (up to 100 characters) is looked for in the title and the text, any case;
 * no q lists every such post. topic narrows to posts published with that 주제.
 */
export interface SearchItem extends FeedItem {
  topic: string | null;
  likeCount: number;
}
