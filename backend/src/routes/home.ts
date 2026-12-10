// 블로그 첫 화면의 핫토픽 · 이달의 블로그 (button_action.md 8-2, 8-10, 8-11; 공동작업규칙 4절 최성원). Types in /api/home.ts.
// Mounted at /api/home. Counted from public posts, since admin picks (home_picks) are not made yet. Read only, no sign-in.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { ok } from "../http/response";
import {
  EXCERPT, HOT_TOPIC_MAX, HOT_TOPIC_POSTS, MONTHLY_MAX, MONTHLY_PHOTOS, hotTopicSince, monthRangeUtc, parseMonth, toHotTopics, toMonthlyBlogs,
  type HotRow, type MonthlyRow, type PhotoRow,
} from "./home-schema";

const PUBLIC = "p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post'";

export const homeRouter = Router();

homeRouter.get("/hot-topics", async (_req, res) => {
  const { results } = await env.DB.prepare(
    `WITH recent AS (
       SELECT p.* FROM posts p WHERE ${PUBLIC} AND p.published_at >= ? AND p.topic IS NOT NULL AND trim(p.topic) <> ''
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
  ok(res, toHotTopics(results));
});

homeRouter.get("/monthly-blogs", async (req, res) => {
  const [from, to] = monthRangeUtc(parseMonth(req.query.month));
  const { results: blogs } = await env.DB.prepare(
    `WITH m AS (
       SELECT p.author_id, count(*) AS n, max(p.published_at) AS last FROM posts p
        WHERE ${PUBLIC} AND p.published_at >= ? AND p.published_at < ? GROUP BY p.author_id ORDER BY n DESC, last DESC LIMIT ?
     )
     SELECT m.author_id AS user_id, u.nickname, u.login_id, b.title, b.intro, m.n AS month_posts,
            (SELECT count(*) FROM posts p WHERE p.author_id = m.author_id AND ${PUBLIC}) AS post_count
       FROM m JOIN users u ON u.id = m.author_id LEFT JOIN blog_profiles b ON b.user_id = m.author_id
      ORDER BY m.n DESC, m.last DESC`,
  )
    .bind(from, to, MONTHLY_MAX)
    .all<MonthlyRow>();
  if (blogs.length === 0) { ok(res, []); return; }
  const ids = blogs.map((b) => b.user_id);
  const { results: photos } = await env.DB.prepare(
    `SELECT author_id, id, cover FROM (
       SELECT p.author_id, p.id, p.cover_photo_id AS cover,
              ROW_NUMBER() OVER (PARTITION BY p.author_id ORDER BY p.published_at DESC, p.id DESC) AS rn
         FROM posts p WHERE ${PUBLIC} AND p.cover_photo_id IS NOT NULL AND p.author_id IN (${ids.map(() => "?").join(", ")})
     ) WHERE rn <= ? ORDER BY author_id, rn`,
  )
    .bind(...ids, MONTHLY_PHOTOS)
    .all<PhotoRow>();
  ok(res, toMonthlyBlogs(blogs, photos));
});
