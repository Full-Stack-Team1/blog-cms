// 검색 inputs and pages (button_action.md 8-9). No Workers imports, so it is unit-tested.
import type { SearchItem, SearchSort } from "@api/search";
import { cursorParam, encodeCursor, type Cursor } from "../http/cursor";
import { ApiError } from "../http/errors";

/** Results per page. */
export const SEARCH_PAGE_SIZE = 20;
/** Longest search words. */
export const SEARCH_Q_MAX = 100;
/** Same limit as posts.topic (0002). */
export const SEARCH_TOPIC_MAX = 30;
/** Characters of the post's text a result shows. */
export const SEARCH_EXCERPT = 150;
/** ♡ counts are written with this many digits in the sort key, so the key sorts as text. */
const LIKE_DIGITS = 10;

export interface SearchQuery {
  q: string | null;
  topic: string | null;
  sort: SearchSort;
  cursor: Cursor | null;
}

const bad = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** One optional text value of the address: missing or blank is null; twice (?q=a&q=b) is refused. */
function text(value: unknown, name: string, max: number): string | null {
  if (value === undefined) return null;
  if (typeof value !== "string") throw bad(`${name}는 한 번만 보내 주세요.`);
  const clean = value.trim();
  if (!clean) return null;
  if ([...clean].length > max) throw bad(`${name}는 ${max}자까지 보낼 수 있습니다.`);
  return clean;
}

export function parseSearchQuery(query: Record<string, unknown>): SearchQuery {
  const sort = query.sort === undefined || query.sort === "latest" ? "latest" : query.sort === "popular" ? "popular" : null;
  if (!sort) throw bad("sort는 latest 또는 popular로 보내 주세요.");
  return {
    q: text(query.q, "검색어(q)", SEARCH_Q_MAX),
    topic: text(query.topic, "주제(topic)", SEARCH_TOPIC_MAX),
    sort,
    cursor: cursorParam(query.cursor),
  };
}

/**
 * The text both sorts page by, as SQL over p.published_at and like_count: latest is the publish time; popular is the ♡
 * count written with fixed digits, then the publish time, so text order is the order the list shows.
 */
export function sortKeySql(sort: SearchSort): string {
  return sort === "latest" ? "p.published_at" : `printf('%0${LIKE_DIGITS}d', like_count) || '|' || p.published_at`;
}

export interface SearchRow {
  id: string;
  slug: string | null;
  author_id: string;
  nickname: string | null;
  login_id: string | null;
  title: string;
  excerpt: string;
  cover: string | null;
  topic: string | null;
  like_count: number;
  published_at: string;
  sort_key: string;
}

/** Rows fetched one past the page; that extra row only tells whether there is a next page. */
export function toSearchPage(rows: SearchRow[]): { items: SearchItem[]; nextCursor: string | null } {
  const page = rows.slice(0, SEARCH_PAGE_SIZE);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      id: r.id,
      author: { id: r.author_id, nickname: r.nickname, loginId: r.login_id },
      title: r.title,
      excerpt: r.excerpt,
      coverUrl: r.cover ? `/api/media/${r.cover}` : null,
      publishedAt: r.published_at,
      slug: r.slug,
      topic: r.topic,
      likeCount: r.like_count,
    })),
    nextCursor: rows.length > SEARCH_PAGE_SIZE && last ? encodeCursor({ at: last.sort_key, id: last.id }) : null,
  };
}
