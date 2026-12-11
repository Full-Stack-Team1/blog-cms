// 통계 (button_action.md 8-8, 8-13, 공동작업규칙 4절 최성원). Types in /api/stats.ts.
// postReadRouter is mounted at /api/posts (POST /:id/read, called by the 글 보기 screen); statsRouter at /api/stats.
// Every number is my own blog's: there is no way to ask for someone else's.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { z } from "zod";
import type { PostReadResult, StatsPoint, StatsReferrer, StatsSummary } from "@api/stats";
import type { PostVisibility } from "@api/posts";
import { requireUser } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { canRead, neighborColumns, parsePostId, postNotFound, type NeighborFlags } from "./posts-schema";
import {
  addDays, cleanReferrer, dayStartUtc, daysUntil, deviceOf, kstDay, KST_DAY_SQL, parseReferrerQuery, parseStatsQuery, periodLabels,
  periodLabelSql, POPULAR_MAX, READ_AGAIN_MINUTES, RECENT_DAYS, RECENT_POSTS, REFERRER_ROWS_MAX, REFERRERS_MAX, SUMMARY_DAYS,
  toChannels, toInflow, toKeywords,
} from "./stats-schema";

const LIVE_POST = "p.status = 'PUBLISHED' AND p.deleted_at IS NULL";
const EXCERPT = 150;
const ReadBody = z.strictObject({ referrer: z.string({ error: "referrer는 주소 글자로 보내 주세요." }).max(2000).nullable().optional() });

export const postReadRouter = Router();

/** 글 보기: count a read of someone else's post (not mine, not again within 30 minutes). */
postReadRouter.post("/:id/read", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  const { referrer } = parseInput(ReadBody, req.body ?? {});
  const post = await env.DB.prepare(`SELECT p.author_id, p.visibility, ${neighborColumns("p")} FROM posts p WHERE p.id = ? AND ${LIVE_POST}`)
    .bind(me, me, id)
    .first<{ author_id: string; visibility: PostVisibility } & NeighborFlags>();
  if (!post || !canRead(post, me, false)) throw postNotFound();
  let counted = false;
  if (post.author_id !== me) {
    const since = new Date(Date.now() - READ_AGAIN_MINUTES * 60_000).toISOString();
    // One statement, so two reads at once still make one row.
    const r = await env.DB.prepare(
      `INSERT INTO post_reads (post_id, blog_id, viewer_id, referrer, device)
       SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM post_reads WHERE viewer_id = ? AND post_id = ? AND created_at > ?)`,
    )
      .bind(id, post.author_id, me, cleanReferrer(referrer, req.get("host") ?? ""), deviceOf(req.get("user-agent")), me, id, since)
      .run();
    counted = (r.meta.changes ?? 0) > 0;
  }
  const data: PostReadResult = { counted };
  ok(res, data);
});

export const statsRouter = Router();

/** 블로그관리 홈: numbers, the 30-day chart, 최근 7일 boxes and my newest posts. */
statsRouter.get("/summary", async (_req, res) => {
  const me = requireUser(res);
  const today = kstDay(new Date());
  const days = daysUntil(today, SUMMARY_DAYS);
  const week = dayStartUtc(addDays(today, -RECENT_DAYS + 1));
  const [daily, totals, subscribers, popular, referrers, recent, devices] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${KST_DAY_SQL} AS day, count(*) AS views, count(DISTINCT viewer_id) AS visitors
         FROM post_reads WHERE blog_id = ? AND created_at >= ? GROUP BY day`,
    ).bind(me, dayStartUtc(days[0])),
    env.DB.prepare(
      `SELECT count(*) AS views, (SELECT count(*) FROM (SELECT DISTINCT viewer_id, ${KST_DAY_SQL} FROM post_reads WHERE blog_id = ?)) AS visitors
         FROM post_reads WHERE blog_id = ?`,
    ).bind(me, me),
    env.DB.prepare("SELECT count(*) AS n FROM neighbors WHERE target_id = ?").bind(me),
    env.DB.prepare(
      `SELECT r.post_id, p.title, count(*) AS reads FROM post_reads r JOIN posts p ON p.id = r.post_id
        WHERE r.blog_id = ? AND r.created_at >= ? AND p.visibility = 'public' AND p.kind = 'post' AND ${LIVE_POST}
        GROUP BY r.post_id ORDER BY reads DESC, r.post_id LIMIT ?`,
    ).bind(me, week, POPULAR_MAX),
    env.DB.prepare(
      "SELECT referrer, count(*) AS n FROM post_reads WHERE blog_id = ? AND created_at >= ? GROUP BY referrer ORDER BY n DESC LIMIT ?",
    ).bind(me, week, REFERRER_ROWS_MAX),
    env.DB.prepare(
      `SELECT p.id, p.title, p.cover_photo_id AS cover, substr(p.plain_text, 1, ${EXCERPT}) AS excerpt, p.visibility
         FROM posts p WHERE p.author_id = ? AND p.kind = 'post' AND ${LIVE_POST} ORDER BY p.published_at DESC, p.id DESC LIMIT ?`,
    ).bind(me, RECENT_POSTS),
    // 디바이스 (0018): reads that say PC or 모바일, last 7 days.
    env.DB.prepare("SELECT device, count(*) AS n FROM post_reads WHERE blog_id = ? AND created_at >= ? GROUP BY device").bind(me, week),
  ]);
  const byDay = new Map((daily.results as { day: string; views: number; visitors: number }[]).map((r) => [r.day, r]));
  const series = days.map((date) => ({ date, views: byDay.get(date)?.views ?? 0, visitors: byDay.get(date)?.visitors ?? 0 }));
  const total = (totals.results[0] ?? { views: 0, visitors: 0 }) as { views: number; visitors: number };
  const at = (i: number) => series[series.length - 1 - i];
  const refRows = referrers.results as { referrer: string | null; n: number }[];
  const data: StatsSummary = {
    at: today,
    views: { today: at(0).views, yesterday: at(1).views, total: total.views },
    visitors: { today: at(0).visitors, yesterday: at(1).visitors, total: total.visitors },
    subscribers: (subscribers.results[0] as { n: number } | undefined)?.n ?? 0,
    daily: series,
    popular: (popular.results as { post_id: string; title: string; reads: number }[]).map((r) => ({ postId: r.post_id, title: r.title, reads: r.reads })),
    channels: toChannels(refRows),
    keywords: toKeywords(refRows),
    inflow: toInflow(refRows, devices.results as { device: string | null; n: number }[]),
    recent: (recent.results as { id: string; title: string; cover: string | null; excerpt: string; visibility: PostVisibility }[]).map((r) => ({
      postId: r.id, title: r.title, photo: r.cover ? `/api/media/${r.cover}` : null, excerpt: r.excerpt, visibility: r.visibility,
    })),
  };
  ok(res, data);
});

/** 방문 통계·통계 탭: views or visitors per day, week or month, split by who read (피이웃·서로이웃·기타). */
statsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const today = kstDay(new Date());
  const { metric, period, to, count } = parseStatsQuery(req.query as Record<string, unknown>, today);
  const { labels, from } = periodLabels(period, to, count);
  const label = periodLabelSql(period, "day");
  // Who each reader is to me: added me and I added them (mutual), added me only (follower), or neither (other).
  const kind = `CASE WHEN EXISTS (SELECT 1 FROM neighbors a WHERE a.user_id = r.viewer_id AND a.target_id = r.blog_id)
                     THEN CASE WHEN EXISTS (SELECT 1 FROM neighbors b WHERE b.user_id = r.blog_id AND b.target_id = r.viewer_id) THEN 'mutual' ELSE 'follower' END
                     ELSE 'other' END`;
  const measure = metric === "views" ? "count(*)" : "count(DISTINCT viewer_id)";
  const { results } = await env.DB.prepare(
    `SELECT label, kind, ${measure} AS n FROM (
       SELECT ${label} AS label, kind, viewer_id FROM (
         SELECT ${KST_DAY_SQL.replace("created_at", "r.created_at")} AS day, r.viewer_id, ${kind} AS kind
           FROM post_reads r WHERE r.blog_id = ? AND r.created_at >= ? AND r.created_at < ?
       )
     ) GROUP BY label, kind`,
  )
    .bind(me, dayStartUtc(from), dayStartUtc(addDays(to, 1)))
    .all<{ label: string; kind: "mutual" | "follower" | "other"; n: number }>();
  const points = new Map<string, StatsPoint>(labels.map((l) => [l, { label: l, total: 0, follower: 0, mutual: 0, other: 0 }]));
  for (const row of results) {
    const point = points.get(row.label);
    if (point) point[row.kind] += row.n;
  }
  // total is the sum of the three kinds (a visitor whose kind changed within the period counts in each).
  const data = labels.map((l) => {
    const p = points.get(l)!;
    return { ...p, total: p.follower + p.mutual + p.other };
  });
  ok(res, data);
});

/** 유입 경로: the outside pages readers came from in the last days, newest or most first. */
statsRouter.get("/referrers", async (req, res) => {
  const me = requireUser(res);
  const { days, sort } = parseReferrerQuery(req.query as Record<string, unknown>);
  const since = dayStartUtc(addDays(kstDay(new Date()), -days + 1));
  const { results } = await env.DB.prepare(
    `SELECT referrer AS url, count(*) AS count, max(created_at) AS lastAt FROM post_reads
      WHERE blog_id = ? AND created_at >= ? AND referrer IS NOT NULL
      GROUP BY referrer ORDER BY ${sort === "count" ? "count DESC, lastAt DESC" : "lastAt DESC"} LIMIT ?`,
  )
    .bind(me, since, REFERRERS_MAX)
    .all<StatsReferrer>();
  ok(res, results);
});
