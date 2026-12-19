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

const SORTS: readonly SearchSort[] = ["latest", "popular", "accuracy"];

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
  const sort = query.sort === undefined ? "latest" : SORTS.find((s) => s === query.sort);
  if (!sort) throw bad("sort는 latest, popular, accuracy 중 하나로 보내 주세요.");
  return {
    q: text(query.q, "검색어(q)", SEARCH_Q_MAX),
    topic: text(query.topic, "주제(topic)", SEARCH_TOPIC_MAX),
    sort,
    cursor: cursorParam(query.cursor),
  };
}

/**
 * The text every sort pages by, as SQL over p.published_at, like_count and match_rank: latest is the publish time; popular is
 * the ♡ count written with fixed digits, then the publish time; accuracy is the one-digit match rank, then the publish time.
 * So text order is the order the list shows.
 */
export function sortKeySql(sort: SearchSort): string {
  if (sort === "popular") return `printf('%0${LIKE_DIGITS}d', like_count) || '|' || p.published_at`;
  return sort === "accuracy" ? "match_rank || '|' || p.published_at" : "p.published_at";
}

/** How closely a post matches q (#609), 5 best: title is q · title starts with q · title has q · a tag is q · only the text has q. */
const MATCH_RANK_SQL = `CASE
                    WHEN lower(trim(p.title)) = lower(?) THEN 5
                    WHEN instr(lower(p.title), lower(?)) = 1 THEN 4
                    WHEN instr(lower(p.title), lower(?)) > 0 THEN 3
                    WHEN EXISTS (SELECT 1 FROM post_tags t WHERE t.post_id = p.id AND lower(t.tag) = lower(?)) THEN 2
                    ELSE 1 END`;

/**
 * The whole search as SQL and its values, one row past the page. Words are found with instr(lower(..)) rather than LIKE:
 * D1's LIKE fails on long patterns (same as 글 관리 검색, #276).
 */
export function searchSql({ q, topic, sort: asked, cursor }: SearchQuery): { sql: string; binds: (string | number)[] } {
  const sort = asked === "accuracy" && !q ? "latest" : asked;
  const ranked = sort === "accuracy" && q ? q : null;
  const binds: (string | number)[] = ranked ? [ranked, ranked, ranked, ranked.replace(/^#/, "")] : [];
  const where: string[] = [];
  if (q) { where.push("(instr(lower(p.title), lower(?)) > 0 OR instr(lower(p.plain_text), lower(?)) > 0)"); binds.push(q, q); }
  if (topic) { where.push("p.topic = ?"); binds.push(topic); }
  if (cursor) binds.push(cursor.at, cursor.id);
  binds.push(SEARCH_PAGE_SIZE + 1);
  // The sort key and what it is made of are columns of the inner queries, so the page boundary can compare them.
  const sql = `SELECT * FROM (
       SELECT id, slug, author_id, nickname, login_id, title, excerpt, cover, topic, like_count, published_at,
              ${sortKeySql(sort)} AS sort_key
         FROM (
           SELECT p.id, p.slug, p.author_id, u.nickname, u.login_id, p.title, substr(p.plain_text, 1, ${SEARCH_EXCERPT}) AS excerpt,
                  p.cover_photo_id AS cover, p.topic, p.published_at,
                  ${ranked ? `${MATCH_RANK_SQL} AS match_rank,` : ""}
                  (SELECT count(*) FROM post_likes l WHERE l.post_id = p.id) AS like_count
             FROM posts p LEFT JOIN users u ON u.id = p.author_id
            WHERE p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post' AND p.allow_search = 1
              ${where.map((w) => `AND ${w}`).join(" ")}
         ) p
     ) ${cursor ? "WHERE (sort_key, id) < (?, ?)" : ""}
     ORDER BY sort_key DESC, id DESC LIMIT ?`;
  return { sql, binds };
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
