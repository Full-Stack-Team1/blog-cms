// 통계 inputs, days and sorting of referrers (button_action.md 8-8). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { StatsChannel, StatsInflow, StatsMetric, StatsPeriod } from "@api/stats";
import { ApiError } from "../http/errors";

/** A second read of the same post by the same person within this time is not counted again. */
export const READ_AGAIN_MINUTES = 30;
export const REFERRER_MAX = 500;
/** Days on the 블로그관리 홈 chart, and of its 최근 7일 boxes. */
export const SUMMARY_DAYS = 30;
export const RECENT_DAYS = 7;
export const POPULAR_MAX = 9;
export const KEYWORDS_MAX = 10;
export const RECENT_POSTS = 4;
export const STATS_COUNT_DEFAULT = 21;
export const STATS_COUNT_MAX = 60;
export const REFERRERS_MAX = 50;
export const REFERRER_DAYS_MAX = 30;
/** Distinct referrers read to work out channels and keywords. */
export const REFERRER_ROWS_MAX = 1000;

const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const bad = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** The Korean day (UTC+9) of a moment. */
export const kstDay = (at: Date): string => new Date(at.getTime() + KST_MS).toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** The UTC moment a Korean day starts, as stored in created_at. */
export const dayStartUtc = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) - KST_MS).toISOString();
/** n days ending with `last`, oldest first. */
export const daysUntil = (last: string, n: number): string[] => Array.from({ length: n }, (_, i) => addDays(last, i - n + 1));

/** The Korean day of created_at, as SQL. */
export const KST_DAY_SQL = "date(created_at, '+9 hours')";

/** Only an outside http(s) page is kept: my own site's pages, other schemes and junk are dropped. */
export function cleanReferrer(value: unknown, ownHost: string): string | null {
  if (typeof value !== "string" || value.length > REFERRER_MAX) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.host === ownHost) return null;
    url.username = "";
    url.password = "";
    return url.toString().slice(0, REFERRER_MAX);
  } catch {
    return null;
  }
}

const SEARCH_HOSTS = ["google.", "naver.com", "daum.net", "bing.com", "yahoo.", "duckduckgo.com", "zum.com", "nate.com"];
const SNS_HOSTS = ["facebook.com", "instagram.com", "twitter.com", "x.com", "t.co", "kakao.com", "band.us", "threads.net", "youtube.com", "tiktok.com", "linkedin.com"];
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };
const has = (host: string, names: string[]) => names.some((n) => (n.endsWith(".") ? host.includes(n) : host === n || host.endsWith(`.${n}`)));

/** 검색 · SNS names for the inflow table, host part → name. The last one of each list catches the rest. */
const SEARCH_NAMES: [string, string][] = [
  ["naver.com", "네이버 검색"], ["daum.net", "다음 검색"], ["google.", "구글 검색"], ["zum.com", "줌 검색"], ["bing.com", "빙 검색"], ["yahoo.", "야후 검색"],
];
const SNS_NAMES: [string, string][] = [
  ["story.kakao.com", "카카오스토리"], ["kakao.com", "카카오톡"], ["facebook.com", "페이스북"], ["twitter.com", "트위터"], ["x.com", "트위터"], ["t.co", "트위터"],
  ["youtube.com", "유튜브"], ["instagram.com", "인스타그램"],
];
export const SEARCH_LIST = [...new Set(SEARCH_NAMES.map(([, n]) => n)), "기타 검색"];
export const SNS_LIST = [...new Set(SNS_NAMES.map(([, n]) => n)), "기타 SNS"];

/** PC or 모바일 from the User-Agent; null when there is none. */
export function deviceOf(userAgent: string | undefined | null): "pc" | "mobile" | null {
  if (!userAgent) return null;
  return /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent) ? "mobile" : "pc";
}

/** Rows of (referrer, reads) and (device, reads) → the inflow table. */
export function toInflow(
  refs: { referrer: string | null; n: number }[],
  devices: { device: string | null; n: number }[],
): StatsInflow {
  const search = new Map(SEARCH_LIST.map((n) => [n, 0]));
  const sns = new Map(SNS_LIST.map((n) => [n, 0]));
  let direct = 0, otherSite = 0;
  for (const row of refs) {
    const channel = channelOf(row.referrer);
    const host = row.referrer ? hostOf(row.referrer) : "";
    if (channel === "검색") {
      const name = SEARCH_NAMES.find(([h]) => has(host, [h]))?.[1] ?? "기타 검색";
      search.set(name, (search.get(name) ?? 0) + row.n);
    } else if (channel === "SNS") {
      const name = SNS_NAMES.find(([h]) => has(host, [h]))?.[1] ?? "기타 SNS";
      sns.set(name, (sns.get(name) ?? 0) + row.n);
    } else if (row.referrer) otherSite += row.n;
    else direct += row.n;
  }
  const pc = devices.filter((d) => d.device === "pc").reduce((a, d) => a + d.n, 0);
  const mobile = devices.filter((d) => d.device === "mobile").reduce((a, d) => a + d.n, 0);
  const total = pc + mobile;
  const pcPercent = total ? Math.round((pc * 1000) / total) / 10 : 0;
  return {
    search: [...search].map(([name, count]) => ({ name, count })),
    sns: [...sns].map(([name, count]) => ({ name, count })),
    other: [{ name: "직접 유입", count: direct }, { name: "기타 유입", count: otherSite }],
    device: [{ name: "PC", percent: pcPercent }, { name: "모바일", percent: total ? Math.round((100 - pcPercent) * 10) / 10 : 0 }],
  };
}

/** Where a read came from. No referrer (typed address, bookmarks, this site) is 기타. */
export function channelOf(referrer: string | null): StatsChannel {
  if (!referrer) return "기타";
  const host = hostOf(referrer);
  if (has(host, SEARCH_HOSTS)) return "검색";
  if (has(host, SNS_HOSTS)) return "SNS";
  return "기타";
}

const KEYWORD_PARAMS = ["q", "query", "wd", "p", "search_query", "keyword"];
/** The search words in a search page's address, if any. */
export function keywordOf(referrer: string | null): string | null {
  if (!referrer || channelOf(referrer) !== "검색") return null;
  try {
    const params = new URL(referrer).searchParams;
    for (const name of KEYWORD_PARAMS) {
      const word = params.get(name)?.trim();
      if (word) return word.slice(0, 100);
    }
  } catch {
    // no words
  }
  return null;
}

const CHANNELS: StatsChannel[] = ["검색", "SNS", "기타"];
/** Reads per referrer → percents that add up to 100 (largest remainders get the leftover points). */
export function toChannels(rows: { referrer: string | null; n: number }[]): { name: StatsChannel; percent: number }[] {
  const counts = new Map<StatsChannel, number>(CHANNELS.map((c) => [c, 0]));
  for (const row of rows) counts.set(channelOf(row.referrer), (counts.get(channelOf(row.referrer)) ?? 0) + row.n);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return CHANNELS.map((name) => ({ name, percent: 0 }));
  const exact = CHANNELS.map((name) => ({ name, value: ((counts.get(name) ?? 0) * 100) / total }));
  const out = exact.map((e) => ({ name: e.name, percent: Math.floor(e.value) }));
  let left = 100 - out.reduce((a, b) => a + b.percent, 0);
  for (const i of exact.map((e, i) => ({ i, r: e.value - Math.floor(e.value) })).sort((a, b) => b.r - a.r).map((x) => x.i)) {
    if (left <= 0) break;
    out[i].percent += 1;
    left -= 1;
  }
  return out;
}

/** Reads per referrer → search words, most first. */
export function toKeywords(rows: { referrer: string | null; n: number }[]): { word: string; count: number }[] {
  const words = new Map<string, number>();
  for (const row of rows) {
    const word = keywordOf(row.referrer);
    if (word) words.set(word, (words.get(word) ?? 0) + row.n);
  }
  return [...words].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, KEYWORDS_MAX);
}

function one(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw bad(`${name}는 한 번만 보내 주세요.`);
  return value;
}

function realDay(value: string, name: string): string {
  if (!DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw bad(`${name}는 YYYY-MM-DD 날짜로 보내 주세요.`);
  }
  return value;
}

export interface StatsQuery {
  metric: StatsMetric;
  period: StatsPeriod;
  to: string;
  count: number;
}

export function parseStatsQuery(query: Record<string, unknown>, today: string): StatsQuery {
  const metric = one(query.metric, "metric") ?? "views";
  if (metric !== "views" && metric !== "visitors") throw bad("metric은 views 또는 visitors로 보내 주세요.");
  const period = one(query.period, "period") ?? "day";
  if (period !== "day" && period !== "week" && period !== "month") throw bad("period는 day·week·month 중 하나로 보내 주세요.");
  const toText = one(query.to, "to") ?? one(query.date, "date");
  const to = toText === undefined ? today : realDay(toText, "to");
  if (to > today) throw bad("오늘 이후 날짜는 고를 수 없습니다.");
  const countText = one(query.count, "count");
  const count = countText === undefined ? STATS_COUNT_DEFAULT : Number(countText);
  if (!Number.isInteger(count) || count < 1 || count > STATS_COUNT_MAX) throw bad(`count는 1~${STATS_COUNT_MAX} 사이 정수로 보내 주세요.`);
  return { metric, period, to, count };
}

/** Monday of the week holding `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** The labels of count periods ending with the one holding `to`, oldest first, and the first day they cover. */
export function periodLabels(period: StatsPeriod, to: string, count: number): { labels: string[]; from: string } {
  if (period === "day") return { labels: daysUntil(to, count), from: addDays(to, -count + 1) };
  if (period === "week") {
    const last = weekStart(to);
    const labels = Array.from({ length: count }, (_, i) => addDays(last, (i - count + 1) * 7));
    return { labels, from: labels[0] };
  }
  const [y, m] = to.split("-").map(Number);
  const labels = Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
  return { labels, from: `${labels[0]}-01` };
}

/** The label a Korean day falls in, as SQL over the day expression `d`. */
export function periodLabelSql(period: StatsPeriod, d: string): string {
  if (period === "day") return d;
  if (period === "month") return `substr(${d}, 1, 7)`;
  return `date(${d}, '-' || ((CAST(strftime('%w', ${d}) AS INTEGER) + 6) % 7) || ' days')`;
}

export function parseReferrerQuery(query: Record<string, unknown>): { days: number; sort: "latest" | "count" } {
  const daysText = one(query.days, "days");
  const days = daysText === undefined ? 3 : Number(daysText);
  if (!Number.isInteger(days) || days < 1 || days > REFERRER_DAYS_MAX) throw bad(`days는 1~${REFERRER_DAYS_MAX} 사이 정수로 보내 주세요.`);
  const sort = one(query.sort, "sort") ?? "latest";
  if (sort !== "latest" && sort !== "count") throw bad("sort는 latest 또는 count로 보내 주세요.");
  return { days, sort };
}

/** POST /api/posts/:id/read body: the page the reader came from. */
export const PostReadBody = z.strictObject({ referrer: z.string({ error: "referrer는 주소 글자로 보내 주세요." }).max(2000).nullable().optional() });
