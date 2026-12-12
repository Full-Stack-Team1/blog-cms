// 탐색·위 막대 검색 (button_action.md 8-9, 공동작업규칙 4절 최성원). Types in /api/search.ts. Mounted at /api/search.
// Words are found with instr(lower(..)) rather than LIKE: D1's LIKE fails on long patterns (same as 글 관리 검색, #276).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireUser } from "../http/auth";
import { ok } from "../http/response";
import { isHiddenTopic } from "./home-layout";
import { parseSearchQuery, SEARCH_EXCERPT, SEARCH_PAGE_SIZE, sortKeySql, toSearchPage, type SearchRow } from "./search-schema";

export const searchRouter = Router();

searchRouter.get("/", async (req, res) => {
  requireUser(res);
  const { q, topic, sort, cursor } = parseSearchQuery(req.query as Record<string, unknown>);
  // 운영자가 숨긴 주제(#433)로는 아무것도 찾지 않는다.
  if (topic && (await isHiddenTopic(topic))) {
    ok(res, [], { nextCursor: null });
    return;
  }
  const where: string[] = [];
  const binds: unknown[] = [];
  if (q) { where.push("(instr(lower(p.title), lower(?)) > 0 OR instr(lower(p.plain_text), lower(?)) > 0)"); binds.push(q, q); }
  if (topic) { where.push("p.topic = ?"); binds.push(topic); }
  // The sort key and like_count are columns of the inner query, so the page boundary can compare them.
  const after = cursor ? "WHERE (sort_key, id) < (?, ?)" : "";
  const { results } = await env.DB.prepare(
    `SELECT * FROM (
       SELECT id, slug, author_id, nickname, login_id, title, excerpt, cover, topic, like_count, published_at,
              ${sortKeySql(sort)} AS sort_key
         FROM (
           SELECT p.id, p.slug, p.author_id, u.nickname, u.login_id, p.title, substr(p.plain_text, 1, ${SEARCH_EXCERPT}) AS excerpt,
                  p.cover_photo_id AS cover, p.topic, p.published_at,
                  (SELECT count(*) FROM post_likes l WHERE l.post_id = p.id) AS like_count
             FROM posts p LEFT JOIN users u ON u.id = p.author_id
            WHERE p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post' AND p.allow_search = 1
              ${where.map((w) => `AND ${w}`).join(" ")}
         ) p
     ) ${after}
     ORDER BY sort_key DESC, id DESC LIMIT ?`,
  )
    .bind(...binds, ...(cursor ? [cursor.at, cursor.id] : []), SEARCH_PAGE_SIZE + 1)
    .all<SearchRow>();
  const { items, nextCursor } = toSearchPage(results);
  ok(res, items, { nextCursor });
});
