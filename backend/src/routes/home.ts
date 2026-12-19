// 블로그 첫 화면의 핫토픽 · 이달의 블로그 (button_action.md 8-2, 8-10, 8-11; 공동작업규칙 4절 최성원). Types in /api/home.ts.
// Mounted at /api/home. Counted from public posts, since admin picks (home_picks) are not made yet. Read only, no sign-in.
// Both lists are the same for every viewer, so they are kept HOME_CACHE_SECONDS in memory (http/memo.ts, 명세 (3)-필수1 캐싱):
// a new post shows on them at most that much later. A post made private, deleted or locked goes at once: before each answer
// the cached posts are checked by id (stillOpen, one primary-key read). Browsers keep nothing (no Cache-Control), for the same reason.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { memo } from "../http/memo";
import { ok } from "../http/response";
import { loadHomeLayout } from "./home-layout";
import { loadPickRows } from "./home-picks";
import { toHomePicks } from "./home-picks-schema";
import {
  EXCERPT, HOT_TOPIC_MAX, HOT_TOPIC_POSTS, MONTHLY_MAX, MONTHLY_PHOTOS, hotTopicPostIds, hotTopicSince, keepOpenHotTopics, keepOpenMonthly,
  monthRangeUtc, monthlyPostIds, parseMonth, toHotTopics, toMonthlyBlogs,
  type HotRow, type MonthlyRow, type PhotoRow, type TopPostRow,
} from "./home-schema";

const PUBLIC = "p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post'";
/**
 * PUBLIC for queries that find posts by author or id (per-blog counts and photos, stillOpen): `+p.visibility` keeps them on
 * the author index (0024) or the primary key instead of the public-posts index (0031), which would read every public post.
 */
const PUBLIC_BY_ID = "p.status = 'PUBLISHED' AND +p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post'";

export const homeRouter = Router();

/** How long the home lists are reused in memory. */
export const HOME_CACHE_SECONDS = 60;

/** Which of these posts are still public now. By id with PUBLIC_BY_ID, so it reads the primary key, not the public-posts index. */
async function stillOpen(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { results } = await env.DB.prepare(`SELECT p.id FROM posts p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${PUBLIC_BY_ID}`)
    .bind(JSON.stringify(ids))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** 블로그 홈 영역 순서·보이기와 숨긴 주제(#433, api/home-layout.ts). 저장하면 home-layout.ts가 이 캐시를 지운다. */
homeRouter.get("/layout", async (_req, res) => {
  ok(res, await memo("home:layout", HOME_CACHE_SECONDS * 1000, () => loadHomeLayout()));
});

/** 운영자가 고른 오늘의 블로그·핫토픽 묶음·FOCUS 묶음(#434, api/home-picks.ts). 공개가 아니게 된 글은 캐시한 뒤에도 바로 빠진다. */
homeRouter.get("/picks", async (_req, res) => {
  const picks = await memo("home:picks", HOME_CACHE_SECONDS * 1000, async () => toHomePicks(await loadPickRows()));
  const open = await stillOpen([...picks.featured, ...picks.hot.flatMap((c) => c.posts), ...picks.focus.flatMap((c) => c.posts)].map((p) => p.id));
  const keep = <T extends { id: string }>(posts: T[]) => posts.filter((p) => open.has(p.id));
  const keepAll = (cs: typeof picks.hot) => cs.map((c) => ({ ...c, posts: keep(c.posts) })).filter((c) => c.posts.length > 0);
  ok(res, { featured: keep(picks.featured), hot: keepAll(picks.hot), focus: keepAll(picks.focus) });
});

homeRouter.get("/hot-topics", async (_req, res) => {
  const data = await memo("home:hot-topics", HOME_CACHE_SECONDS * 1000, () => loadHotTopics());
  ok(res, keepOpenHotTopics(data, await stillOpen(hotTopicPostIds(data))));
});

async function loadHotTopics() {
  const { results } = await env.DB.prepare(
    `WITH recent AS (
       SELECT p.* FROM posts p WHERE ${PUBLIC} AND p.published_at >= ? AND p.topic IS NOT NULL AND trim(p.topic) <> ''
         AND p.topic NOT IN (SELECT topic FROM hidden_topics)
     ), top AS (
       SELECT topic, count(*) AS n, max(published_at) AS last FROM recent GROUP BY topic ORDER BY n DESC, last DESC LIMIT ?
     ), ranked AS (
       SELECT r.*, t.n, t.last,
              ROW_NUMBER() OVER (PARTITION BY r.topic ORDER BY r.cover_photo_id IS NULL, r.published_at DESC, r.id DESC) AS rn
         FROM recent r JOIN top t ON t.topic = r.topic
     )
     SELECT k.topic, k.id, k.title, substr(k.plain_text, 1, ${EXCERPT}) AS excerpt, k.cover_photo_id AS cover, k.author_id,
            u.nickname, u.login_id, k.published_at
       FROM ranked k LEFT JOIN users u ON u.id = k.author_id
      WHERE k.rn <= ?
      ORDER BY k.n DESC, k.last DESC, k.topic, k.rn`,
  )
    .bind(hotTopicSince(), HOT_TOPIC_MAX, HOT_TOPIC_POSTS)
    .all<HotRow>();
  return toHotTopics(results);
}

homeRouter.get("/monthly-blogs", async (req, res) => {
  const month = parseMonth(req.query.month);
  const data = await memo(`home:monthly-blogs:${month}`, HOME_CACHE_SECONDS * 1000, () => loadMonthlyBlogs(month));
  ok(res, keepOpenMonthly(data, await stillOpen(monthlyPostIds(data))));
});


async function loadMonthlyBlogs(month: string) {
  const [from, to] = monthRangeUtc(month);
  // 운영자가 고른 달(#430, monthly_blog_picks 0039)은 고른 순서 그대로, 아니면 그 달 공개 글이 많은 순(자동).
  const { results: picked } = await env.DB.prepare(
    `SELECT k.user_id, u.nickname, u.login_id, b.title, b.intro,
            (SELECT count(*) FROM posts p WHERE p.author_id = k.user_id AND ${PUBLIC_BY_ID} AND p.published_at >= ? AND p.published_at < ?) AS month_posts,
            (SELECT count(*) FROM posts p WHERE p.author_id = k.user_id AND ${PUBLIC_BY_ID}) AS post_count
       FROM monthly_blog_picks k JOIN users u ON u.id = k.user_id LEFT JOIN blog_profiles b ON b.user_id = k.user_id
      WHERE k.month = ? ORDER BY k.position LIMIT ?`,
  )
    .bind(from, to, month, MONTHLY_MAX)
    .all<MonthlyRow>();
  const blogs = picked.length > 0 ? picked : await autoMonthlyBlogs(from, to);
  if (blogs.length === 0) return [];
  const [photos, tops] = await Promise.all([monthlyPhotos(blogs), monthlyTopPosts(blogs, from, to)]);
  return toMonthlyBlogs(blogs, photos, tops);
}

/** 자동: the blogs that published the most public posts in [from, to). */
async function autoMonthlyBlogs(from: string, to: string) {
  const { results: blogs } = await env.DB.prepare(
    `WITH m AS (
       SELECT p.author_id, count(*) AS n, max(p.published_at) AS last FROM posts p
        WHERE ${PUBLIC} AND p.published_at >= ? AND p.published_at < ? GROUP BY p.author_id ORDER BY n DESC, last DESC LIMIT ?
     )
     SELECT m.author_id AS user_id, u.nickname, u.login_id, b.title, b.intro, m.n AS month_posts,
            (SELECT count(*) FROM posts p WHERE p.author_id = m.author_id AND ${PUBLIC_BY_ID}) AS post_count
       FROM m JOIN users u ON u.id = m.author_id LEFT JOIN blog_profiles b ON b.user_id = m.author_id
      ORDER BY m.n DESC, m.last DESC`,
  )
    .bind(from, to, MONTHLY_MAX)
    .all<MonthlyRow>();
  return blogs;
}

/**
 * Each blog's most popular public post published in [from, to): ♡ count, then reads in that time, then the newest
 * (team lead 2026-12-19, #592). Reads are counted once per blog through post_reads_blog_created (0028).
 */
async function monthlyTopPosts(blogs: MonthlyRow[], from: string, to: string) {
  const ids = JSON.stringify(blogs.map((b) => b.user_id));
  const { results } = await env.DB.prepare(
    `WITH r AS (
       SELECT post_id, count(*) AS n FROM post_reads
        WHERE blog_id IN (SELECT value FROM json_each(?1)) AND created_at >= ?2 AND created_at < ?3 GROUP BY post_id
     ), ranked AS (
       SELECT p.author_id, p.id, p.title, substr(p.plain_text, 1, ${EXCERPT}) AS excerpt, p.cover_photo_id AS cover,
              ROW_NUMBER() OVER (PARTITION BY p.author_id ORDER BY (SELECT count(*) FROM post_likes l WHERE l.post_id = p.id) DESC,
                coalesce(r.n, 0) DESC, p.published_at DESC, p.id DESC) AS rn
         FROM posts p LEFT JOIN r ON r.post_id = p.id
        WHERE ${PUBLIC_BY_ID} AND p.author_id IN (SELECT value FROM json_each(?1)) AND p.published_at >= ?2 AND p.published_at < ?3
     )
     SELECT author_id, id, title, excerpt, cover FROM ranked WHERE rn = 1`,
  )
    .bind(ids, from, to)
    .all<TopPostRow>();
  return results;
}

async function monthlyPhotos(blogs: MonthlyRow[]) {
  const ids = blogs.map((b) => b.user_id);
  const { results: photos } = await env.DB.prepare(
    `SELECT author_id, id, cover FROM (
       SELECT p.author_id, p.id, p.cover_photo_id AS cover,
              ROW_NUMBER() OVER (PARTITION BY p.author_id ORDER BY p.published_at DESC, p.id DESC) AS rn
         FROM posts p WHERE ${PUBLIC_BY_ID} AND p.cover_photo_id IS NOT NULL AND p.author_id IN (${ids.map(() => "?").join(", ")})
     ) WHERE rn <= ? ORDER BY author_id, rn`,
  )
    .bind(...ids, MONTHLY_PHOTOS)
    .all<PhotoRow>();
  return photos;
}
