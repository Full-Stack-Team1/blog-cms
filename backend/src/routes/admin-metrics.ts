// 운영 홈 지표 (api/admin-metrics.ts, docs/operator-design.md 3-1). Mounted at /api/admin/metrics, role=admin (requireAdmin).
// Cloudflare 숫자는 GraphQL Analytics API로(비밀값 CF_ACCOUNT_ID · CF_API_TOKEN, 권한: Account Analytics Read +
// Workers Scripts Read), 블로그 숫자는 D1로 읽는다. 토큰이 없으면 Cloudflare 칸만 비우고 나머지는 그대로 답한다.
// 바깥 길찾기 서비스(ODsay·Naver·TMAP)는 무료 호출 수가 작아서 일부러 부르지 않고, 키 설정과 오늘 쓴 횟수로 판단한다.
import { Router } from "express";
import { env, waitUntil } from "cloudflare:workers";
import type { AdminMetrics, MetricsError, MetricsQuota, MetricsRange, MetricsTarget, MetricsTodo, MetricsWorker } from "@api/admin-metrics";
import { requireAdmin } from "../http/auth";
import { ok } from "../http/response";
import {
  CF_D1_DATABASE_ID,
  CF_GRAPHQL_URL,
  CF_R2_BUCKET,
  CF_SCRIPT_NAME,
  ERROR_KEEP_DAYS,
  ERROR_LIST_SIZE,
  FREE_LIMITS,
  METRICS_CACHE_MS,
  REPORT_OVERDUE_HOURS,
  buildAlerts,
  d1Query,
  d1StorageQuery,
  durableObjectQuery,
  errorPath,
  groups,
  latestMax,
  parseRange,
  r2Classes,
  r2Query,
  rangeWindow,
  readD1,
  readWorker,
  sumRequests,
  utcDate,
  workerQuery,
  workerTotalQuery,
  type Window,
} from "./admin-metrics-schema";
import { LIMITS, periods } from "./place-route-schema";

export const adminMetricsRouter = Router();

const CF_TIMEOUT_MS = 8000;
const PROBE_TIMEOUT_MS = 3000;
const GOOGLE_DISCOVERY = "https://accounts.google.com/.well-known/openid-configuration";

const secret = (name: string): string | null => {
  const v = (env as unknown as Record<string, unknown>)[name];
  return typeof v === "string" && v ? v : null;
};

/* ---------- Cloudflare ---------- */

type Cf = { account: string; token: string };

async function graphql(cf: Cf, query: string, variables: Record<string, string>): Promise<unknown> {
  const r = await fetch(CF_GRAPHQL_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${cf.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { a: cf.account, ...variables } }),
    signal: AbortSignal.timeout(CF_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`GraphQL ${r.status}`);
  return r.json();
}

/** 실패한 부분의 이름을 모아 두고(경고 한 줄), 나머지는 계속 읽는다. */
class Partial {
  failed: string[] = [];
  async run<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (e) {
      console.error(`admin metrics: ${name}`, e instanceof Error ? e.message : e);
      this.failed.push(name);
      return null;
    }
  }
}

async function readWorkerMetrics(cf: Cf, win: Window) {
  const vars = { s: CF_SCRIPT_NAME, from: win.start.toISOString(), to: win.end.toISOString() };
  const previous = await graphql(cf, workerTotalQuery, { ...vars, from: win.prevStart.toISOString(), to: win.start.toISOString() })
    .then((a) => sumRequests(groups(a, "workersInvocationsAdaptive")))
    .catch(() => null);
  try {
    const rows = groups(await graphql(cf, workerQuery(win.bucket), vars), "workersInvocationsAdaptive");
    return readWorker(rows, win.bucket, win, previous);
  } catch {
    // 시간 칸 이름이 맞지 않으면 합계만이라도.
    const rows = groups(await graphql(cf, workerQuery(null), vars), "workersInvocationsAdaptive");
    return readWorker(rows, null, win, previous);
  }
}

async function readD1Metrics(cf: Cf, win: Window, today: string) {
  const vars = { db: CF_D1_DATABASE_ID, from: utcDate(win.start), to: today };
  const hourly = win.bucket !== "day";
  try {
    return readD1(groups(await graphql(cf, d1Query(hourly), vars), "d1AnalyticsAdaptiveGroups"), hourly, win, today);
  } catch (e) {
    if (!hourly) throw e;
    return readD1(groups(await graphql(cf, d1Query(false), vars), "d1AnalyticsAdaptiveGroups"), false, win, today);
  }
}

async function readDeploy(cf: Cf): Promise<AdminMetrics["deploy"]> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.account}/workers/scripts/${CF_SCRIPT_NAME}/deployments?per_page=1`, {
    headers: { Authorization: `Bearer ${cf.token}` },
    signal: AbortSignal.timeout(CF_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`deployments ${r.status}`);
  const body = (await r.json()) as { result?: { deployments?: { created_on?: string; author_email?: string; versions?: { version_id?: string }[] }[] } };
  const d = body.result?.deployments?.[0];
  if (!d) return null;
  return { versionId: d.versions?.[0]?.version_id ?? "", at: d.created_on ?? "", author: d.author_email ?? null };
}

/* ---------- 서비스 상태 ---------- */

async function timed<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number }> {
  const t = Date.now();
  try {
    await fn();
    return { ok: true, ms: Date.now() - t };
  } catch {
    return { ok: false, ms: Date.now() - t };
  }
}

async function placeUsage(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const providers = ["odsay", "naverDirections", "tmapPedestrian"] as const;
  for (const p of providers) {
    const { day } = periods(new Date(), p);
    const row = await env.DB.prepare("SELECT call_count FROM place_api_usage WHERE provider = ? AND period_kind = 'day' AND period_key = ?")
      .bind(p, day)
      .first<{ call_count: number }>();
    out[p] = row?.call_count ?? 0;
  }
  return out;
}

function placeTarget(id: MetricsTarget["id"], name: string, keys: string[], used: number, limit: number | undefined): MetricsTarget {
  if (keys.some((k) => !secret(k))) return { id, name, state: "off", detail: "설정 안 됨" };
  if (limit !== undefined && used >= limit) return { id, name, state: "down", detail: `오늘 한도 다 씀 (${used}/${limit}회)` };
  return { id, name, state: "up", detail: limit === undefined ? `오늘 ${used}회` : `오늘 ${used}/${limit}회` };
}

async function readTargets(started: number, doRequests: number | null): Promise<MetricsTarget[]> {
  const [d1, r2, google, usage] = await Promise.all([
    timed(() => env.DB.prepare("SELECT 1").first()),
    timed(() => env.MEDIA.head("health-check")),
    secret("GOOGLE_CLIENT_ID") && secret("GOOGLE_CLIENT_SECRET")
      ? timed(async () => {
          const r = await fetch(GOOGLE_DISCOVERY, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
          if (!r.ok) throw new Error(String(r.status));
        })
      : Promise.resolve(null),
    placeUsage(),
  ]);
  const ms = (t: { ok: boolean; ms: number }, bad: string) => (t.ok ? `${t.ms}ms` : bad);
  return [
    { id: "worker", name: "Worker API", state: "up", detail: `${Date.now() - started}ms` },
    { id: "d1", name: "D1 DB", state: d1.ok ? "up" : "down", detail: ms(d1, "조회 실패") },
    { id: "r2", name: "R2 파일", state: r2.ok ? "up" : "down", detail: ms(r2, "읽기 실패") },
    {
      id: "chat",
      name: "실시간 대화",
      state: env.USER_HUB ? "up" : "off",
      detail: env.USER_HUB ? (doRequests === null ? "설정됨" : `오늘 요청 ${doRequests.toLocaleString("ko-KR")}`) : "설정 안 됨",
    },
    google === null
      ? { id: "google", name: "Google 로그인", state: "off", detail: "설정 안 됨" }
      : { id: "google", name: "Google 로그인", state: google.ok ? "up" : "down", detail: ms(google, "응답 없음") },
    placeTarget("odsay", "ODsay", ["ODSAY_URI_KEY"], usage.odsay ?? 0, LIMITS.odsay.day),
    placeTarget("naver", "Naver 길찾기", ["NAVER_MAP_CLIENT_ID", "NAVER_MAP_CLIENT_SECRET"], usage.naverDirections ?? 0, LIMITS.naverDirections.day),
    placeTarget("tmap", "TMAP", ["TMAP_APP_KEY"], usage.tmapPedestrian ?? 0, LIMITS.tmapPedestrian.day),
  ];
}

/* ---------- 블로그 숫자 ---------- */

const SINCE = (hours: number) => `strftime('%Y-%m-%dT%H:%M:%fZ','now','-${hours} hours')`;
const TODAY_KST = "strftime('%Y-%m-%dT%H:%M:%fZ', date('now','+9 hours'), '-9 hours')";

async function readTodo(): Promise<MetricsTodo> {
  const [reports, users, posts, comments, reads, locked] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS n, SUM(created_at < ${SINCE(REPORT_OVERDUE_HOURS)}) AS late FROM reports WHERE status = 'pending'`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE created_at >= ${TODAY_KST}`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM posts WHERE status = 'PUBLISHED' AND deleted_at IS NULL AND published_at >= ${TODAY_KST}`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM comments WHERE deleted_at IS NULL AND created_at >= ${TODAY_KST}`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM post_reads WHERE created_at >= ${TODAY_KST}`),
    env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE admin_locked = 1 AND status = 'PUBLISHED' AND deleted_at IS NULL"),
  ]);
  const n = (r: D1Result | undefined, k = "n") => Number((r?.results?.[0] as Record<string, unknown> | undefined)?.[k] ?? 0);
  return {
    reportsPending: n(reports),
    reportsOverdue: n(reports, "late"),
    supportPending: null,
    lockedPosts: n(locked),
    today: { users: n(users), posts: n(posts), comments: n(comments), reads: n(reads) },
  };
}

async function readErrors(win: Window): Promise<MetricsError[]> {
  const r = await env.DB.prepare(
    `SELECT method, path, status, COUNT(*) AS count, MAX(created_at) AS lastAt FROM api_errors
      WHERE created_at >= ? GROUP BY method, path, status ORDER BY lastAt DESC LIMIT ?`,
  )
    .bind(win.start.toISOString(), ERROR_LIST_SIZE)
    .all<MetricsError>();
  return r.results ?? [];
}

/* ---------- 모으기 ---------- */

const cache = new Map<MetricsRange, { at: number; data: AdminMetrics }>();

async function build(range: MetricsRange, started: number): Promise<AdminMetrics> {
  const now = new Date();
  const win = rangeWindow(range, now);
  const today = utcDate(now);
  const monthStart = `${today.slice(0, 7)}-01T00:00:00Z`;
  const account = secret("CF_ACCOUNT_ID"), token = secret("CF_API_TOKEN");
  const cf = account && token ? { account, token } : null;
  const part = new Partial();

  const [workerPart, workerToday, d1, d1Size, r2, doRequests, deploy] = cf
    ? await Promise.all([
        part.run("Worker", () => readWorkerMetrics(cf, win)),
        part.run("Worker 오늘", async () =>
          sumRequests(groups(await graphql(cf, workerTotalQuery, { s: CF_SCRIPT_NAME, from: `${today}T00:00:00Z`, to: now.toISOString() }), "workersInvocationsAdaptive")),
        ),
        part.run("D1", () => readD1Metrics(cf, win, today)),
        part.run("D1 용량", async () =>
          latestMax(groups(await graphql(cf, d1StorageQuery, { db: CF_D1_DATABASE_ID, from: utcDate(new Date(now.getTime() - 3 * 86_400_000)), to: today }), "d1StorageAdaptiveGroups"), "date", "databaseSizeBytes"),
        ),
        part.run("R2", async () => {
          const a = await graphql(cf, r2Query, { b: CF_R2_BUCKET, from: monthStart, to: now.toISOString() });
          const storage = groups(a, "storage");
          return {
            bytes: (latestMax(storage, "datetime", "payloadSize") ?? 0) + (latestMax(storage, "datetime", "metadataSize") ?? 0),
            ...r2Classes(groups(a, "ops")),
          };
        }),
        part.run("Durable Object", async () => sumRequests(groups(await graphql(cf, durableObjectQuery, { from: today }), "durableObjectsInvocationsAdaptiveGroups"))),
        part.run("배포", () => readDeploy(cf)),
      ])
    : [null, null, null, null, null, null, null];

  const [targets, todo, errors] = await Promise.all([readTargets(started, doRequests), readTodo(), readErrors(win)]);

  const MB = 1000 ** 2;
  // 용량은 아직 작아서 MB 소수 첫째 자리까지.
  const toMB = (bytes: number) => Math.round((bytes / MB) * 10) / 10;
  const quotas: MetricsQuota[] = [
    { id: "worker-requests", label: "Worker 요청 (오늘)", used: workerToday, limit: FREE_LIMITS.workerRequestsPerDay, unit: "건" },
    { id: "d1-rows-read", label: "D1 읽은 행 (오늘)", used: d1?.readToday ?? null, limit: FREE_LIMITS.d1RowsReadPerDay, unit: "행" },
    { id: "d1-rows-written", label: "D1 쓴 행 (오늘)", used: d1?.writtenToday ?? null, limit: FREE_LIMITS.d1RowsWrittenPerDay, unit: "행" },
    { id: "d1-storage", label: "D1 저장 용량", used: d1Size === null ? null : toMB(d1Size), limit: FREE_LIMITS.d1StorageBytes / MB, unit: "MB" },
    { id: "r2-storage", label: "R2 저장 용량", used: r2 ? toMB(r2.bytes) : null, limit: FREE_LIMITS.r2StorageBytes / MB, unit: "MB" },
    { id: "r2-class-a", label: "R2 쓰기·목록 (이번 달)", used: r2?.a ?? null, limit: FREE_LIMITS.r2ClassAPerMonth, unit: "회" },
    { id: "r2-class-b", label: "R2 읽기 (이번 달)", used: r2?.b ?? null, limit: FREE_LIMITS.r2ClassBPerMonth, unit: "회" },
  ];
  const cloudflare = { configured: cf !== null, error: part.failed.length ? `${part.failed.join(", ")} 실패` : null };
  const worker: MetricsWorker | null = workerPart?.worker ?? null;

  return {
    range,
    generatedAt: now.toISOString(),
    cloudflare,
    deploy,
    targets,
    alerts: buildAlerts({ cloudflare, targets, quotas, worker, reportsOverdue: todo.reportsOverdue }),
    worker,
    workerSeries: workerPart?.series ?? null,
    d1Series: d1?.series ?? null,
    quotas,
    todo,
    errors,
  };
}

adminMetricsRouter.get("/", async (req, res) => {
  const started = Date.now();
  await requireAdmin(res, env.DB);
  const range = parseRange(req.query.range);
  const hit = cache.get(range);
  if (hit && Date.now() - hit.at < METRICS_CACHE_MS) {
    res.set("Cache-Control", "no-store");
    return ok(res, hit.data);
  }
  const data = await build(range, started);
  cache.set(range, { at: Date.now(), data });
  res.set("Cache-Control", "no-store");
  ok(res, data);
});

/* ---------- 5xx 기록 (http/error-handler.ts가 부른다) ---------- */

export function recordApiError(method: string, path: string, status: number): void {
  waitUntil(
    env.DB.prepare("INSERT INTO api_errors (method, path, status) VALUES (?, ?, ?)")
      .bind(method.slice(0, 10), errorPath(path) || "/", status)
      .run()
      .catch((e: unknown) => console.error("api_errors insert failed", e instanceof Error ? e.message : e)),
  );
}

/** 매시 정각(scheduled.ts): 7일 지난 오류 기록을 지운다. */
export async function deleteOldApiErrors(db: D1Database): Promise<number> {
  const r = await db.prepare(`DELETE FROM api_errors WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-${ERROR_KEEP_DAYS} days')`).run();
  return r.meta.changes ?? 0;
}
