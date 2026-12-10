// 통계 (button_action.md 8-8, 8-13). Types only. Days are Korean days (UTC+9), written YYYY-MM-DD.
import type { PostVisibility } from "./posts";

/** POST /api/posts/:id/read (Idempotency-Key, signed in) body: where the reader came from, outside this site. */
export interface PostReadBody {
  referrer?: string | null;
}

/**
 * POST /api/posts/:id/read → data. counted is false for my own post and for a second read of the same post within
 * 30 minutes. A post I may not read is 404.
 */
export interface PostReadResult {
  counted: boolean;
}

export interface StatsCount {
  today: number;
  yesterday: number;
  total: number;
}

/** GET /api/stats/summary → data: my blog's 블로그관리 홈. */
export interface StatsSummary {
  /** Today (Korean day). */
  at: string;
  views: StatsCount;
  /** One person counts once a day. */
  visitors: StatsCount;
  /** People who added me as a neighbor. */
  subscribers: number;
  /** The last 30 days, oldest first, ending today. */
  daily: { date: string; views: number; visitors: number }[];
  /** My public posts by reads in the last 7 days (9 at most). */
  popular: { postId: string; title: string; reads: number }[];
  /** Where reads of the last 7 days came from, in percent: 검색, SNS, 기타 (no reads: all 0). */
  channels: { name: StatsChannel; percent: number }[];
  /** Search words in the address of the search page readers came from, last 7 days (10 at most). */
  keywords: { word: string; count: number }[];
  /** My 4 newest published posts, private ones too. */
  recent: { postId: string; title: string; photo: string | null; excerpt: string; visibility: PostVisibility }[];
}

export type StatsChannel = "검색" | "SNS" | "기타";
export type StatsMetric = "views" | "visitors";
export type StatsPeriod = "day" | "week" | "month";

/**
 * GET /api/stats?metric=&period=&to=&count= → data: StatsPoint[] oldest first, the last one holding `to` (default today).
 * count: 1–60 (default 21). week starts on Monday; label is the first day (week) or YYYY-MM (month).
 * follower: readers who added me but I did not add back; mutual: 서로이웃; other: everybody else.
 */
export interface StatsPoint {
  label: string;
  total: number;
  follower: number;
  mutual: number;
  other: number;
}

/** GET /api/stats/referrers?days=&sort=latest|count → data: the pages readers came from (50 at most). days 1–30, default 3. */
export interface StatsReferrer {
  url: string;
  count: number;
  lastAt: string;
}
