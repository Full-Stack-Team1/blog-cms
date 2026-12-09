// 장소 API 호출 수와 저장한 경로 (migrations/0030_place_api.sql). Moved from vscodereader/harugil store.ts (spend · cached),
// on D1 instead of Postgres.
import { env } from "cloudflare:workers";
import type { RouteResult } from "@api/places";
import { ApiError } from "../http/errors";
import { LIMITS, ROUTE_CACHE_DAYS, periods, type QuotaProvider } from "./place-route-schema";

/** Counts one call, or 429 when today's (or this month's) limit is reached. Counted before the call is sent. */
export async function spend(provider: QuotaProvider): Promise<void> {
  const limit = LIMITS[provider];
  const { day, month } = periods(new Date(), provider);
  const done: [string, string][] = [];
  for (const [kind, key, max] of [["day", day, limit.day], ["month", month, limit.month]] as const) {
    if (max === undefined) continue;
    const r = await env.DB.prepare(
      `INSERT INTO place_api_usage (provider, period_kind, period_key, call_count) VALUES (?, ?, ?, 1)
       ON CONFLICT (provider, period_kind, period_key) DO UPDATE SET call_count = call_count + 1 WHERE call_count < ?`,
    ).bind(provider, kind, key, max).run();
    if (!r.meta.changes) {
      // Give back what was already counted for the other period.
      for (const [k, p] of done) await env.DB.prepare("UPDATE place_api_usage SET call_count = call_count - 1 WHERE provider = ? AND period_kind = ? AND period_key = ?").bind(provider, k, p).run();
      throw new ApiError(429, "TOO_MANY_REQUESTS", `${limit.label} ${kind === "day" ? "오늘" : "이번 달"} 사용량을 다 썼어요. ${kind === "day" ? "내일" : "다음 달"} 다시 해 주세요.`);
    }
    done.push([kind, key]);
  }
}

/** A saved route younger than a week, or null. */
export async function readRoute(key: string): Promise<RouteResult | null> {
  const row = await env.DB.prepare(`SELECT result FROM place_route_cache WHERE key = ? AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`)
    .bind(key, `-${ROUTE_CACHE_DAYS} days`).first<{ result: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.result) as RouteResult;
  } catch {
    return null;
  }
}

export async function saveRoute(key: string, result: RouteResult): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO place_route_cache (key, result) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET result = excluded.result, created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
  ).bind(key, JSON.stringify(result)).run();
}
