// 운영 홈 지표 (api/admin-metrics.ts): 기간 · Cloudflare 무료 한도 · GraphQL 질의와 답 풀기 · 경고 만들기 · 오류 주소 묶기.
// No Workers imports, so it is unit-tested (test/admin-metrics-schema.test.ts).
import type { MetricsAlert, MetricsQuota, MetricsRange, MetricsSeries, MetricsTarget, MetricsWorker } from "@api/admin-metrics";
import { ApiError } from "../http/errors";

/** wrangler.jsonc와 같아야 한다(Worker 이름 · D1 database_id · R2 bucket_name). */
export const CF_SCRIPT_NAME = "blog-cms";
export const CF_D1_DATABASE_ID = "185f7b6c-8b56-4f87-a539-fde3deb8f5dd";
export const CF_R2_BUCKET = "blog-cms-media";
export const CF_GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql";

/** 같은 답을 다시 쓰는 시간. */
export const METRICS_CACHE_MS = 60_000;

/** Cloudflare 무료 플랜 한도(2026-12 문서: Workers limits, D1 pricing, R2 pricing). 하루 한도는 UTC 0시에 초기화된다. */
export const FREE_LIMITS = {
  workerRequestsPerDay: 100_000,
  d1RowsReadPerDay: 5_000_000,
  d1RowsWrittenPerDay: 100_000,
  d1StorageBytes: 5 * 1000 ** 3,
  r2StorageBytes: 10 * 1000 ** 3,
  r2ClassAPerMonth: 1_000_000,
  r2ClassBPerMonth: 10_000_000,
} as const;

/** 경고 기준(설계: 무료 한도 80% 경고 · 95% 위험, 오류율 1%, 처리 안 한 신고 24시간). */
export const QUOTA_WARN = 0.8;
export const QUOTA_DANGER = 0.95;
export const ERROR_RATE_WARN = 0.01;
/** 요청이 너무 적을 때 오류 1건으로 오류율 경고가 뜨지 않게. */
export const ERROR_RATE_MIN_REQUESTS = 100;
export const REPORT_OVERDUE_HOURS = 24;

export const RANGES: readonly MetricsRange[] = ["1h", "24h", "7d", "30d"];

export function parseRange(raw: unknown): MetricsRange {
  if (raw === undefined) return "24h";
  if (typeof raw === "string" && (RANGES as readonly string[]).includes(raw)) return raw as MetricsRange;
  throw new ApiError(400, "VALIDATION_FAILED", "기간은 1h, 24h, 7d, 30d 중 하나예요.");
}

type Bucket = "fiveMinutes" | "hour" | "day";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SPAN: Record<MetricsRange, { ms: number; bucket: Bucket; step: number }> = {
  "1h": { ms: HOUR, bucket: "fiveMinutes", step: 5 * MINUTE },
  "24h": { ms: DAY, bucket: "hour", step: HOUR },
  "7d": { ms: 7 * DAY, bucket: "day", step: DAY },
  "30d": { ms: 30 * DAY, bucket: "day", step: DAY },
};

export type Window = {
  start: Date;
  end: Date;
  prevStart: Date;
  bucket: Bucket;
  /** 칸의 시작 시각(ISO, UTC), 순서대로. */
  slots: string[];
  /** 화면에 쓰는 칸 이름(한국 시간). */
  labels: string[];
};

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
export const utcDate = (d: Date) => d.toISOString().slice(0, 10);

function floorTo(d: Date, bucket: Bucket): Date {
  const t = new Date(d);
  if (bucket === "day") t.setUTCHours(0, 0, 0, 0);
  else if (bucket === "hour") t.setUTCMinutes(0, 0, 0);
  else t.setUTCMinutes(Math.floor(t.getUTCMinutes() / 5) * 5, 0, 0);
  return t;
}

const KST = "Asia/Seoul";
function label(d: Date, bucket: Bucket): string {
  if (bucket === "day") return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, month: "numeric", day: "numeric" }).format(d);
  return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

/** 고른 기간의 시작·끝과 칸들. 마지막 칸은 지금이 든 칸. */
export function rangeWindow(range: MetricsRange, now: Date): Window {
  const { ms, bucket, step } = SPAN[range];
  const end = now;
  const start = new Date(now.getTime() - ms);
  const first = floorTo(start, bucket).getTime();
  const last = floorTo(now, bucket).getTime();
  const slots: string[] = [];
  const labels: string[] = [];
  for (let t = first; t <= last; t += step) {
    slots.push(iso(new Date(t)));
    labels.push(label(new Date(t), bucket));
  }
  return { start, end, prevStart: new Date(start.getTime() - ms), bucket, slots, labels };
}

/** GraphQL 시간 칸 이름(Workers 데이터셋). */
export const DIMENSION: Record<Bucket, string> = { fiveMinutes: "datetimeFiveMinutes", hour: "datetimeHour", day: "date" };

/** 값 하나를 칸에 넣는다: 칸 시작 ≤ at < 다음 칸 시작. */
export function toSeries(win: Window, rows: { at: string; a: number; b: number }[]): MetricsSeries {
  const a = win.slots.map(() => 0);
  const b = win.slots.map(() => 0);
  const starts = win.slots.map((s) => Date.parse(s));
  for (const r of rows) {
    const t = Date.parse(r.at.length === 10 ? `${r.at}T00:00:00Z` : r.at);
    let i = -1;
    for (let k = 0; k < starts.length; k++) if (starts[k] <= t) i = k;
    if (i < 0) continue;
    a[i] += r.a;
    b[i] += r.b;
  }
  return { labels: win.labels, a, b };
}

/* ---------- GraphQL 질의 ---------- */

export const workerQuery = (bucket: Bucket | null) => `query W($a: String!, $s: String!, $from: Time!, $to: Time!) {
  viewer { accounts(filter: { accountTag: $a }) {
    workersInvocationsAdaptive(limit: 10000, filter: { scriptName: $s, datetime_geq: $from, datetime_leq: $to }) {
      sum { requests errors subrequests }
      quantiles { cpuTimeP50 cpuTimeP99 }
      ${bucket ? `dimensions { ${DIMENSION[bucket]} }` : ""}
    }
  } }
}`;

export const workerTotalQuery = `query WT($a: String!, $s: String!, $from: Time!, $to: Time!) {
  viewer { accounts(filter: { accountTag: $a }) {
    workersInvocationsAdaptive(limit: 10000, filter: { scriptName: $s, datetime_geq: $from, datetime_leq: $to }) {
      sum { requests }
    }
  } }
}`;

export const d1Query = (hourly: boolean) => `query D($a: String!, $db: String!, $from: Date!, $to: Date!) {
  viewer { accounts(filter: { accountTag: $a }) {
    d1AnalyticsAdaptiveGroups(limit: 10000, filter: { databaseId: $db, date_geq: $from, date_leq: $to }) {
      sum { readQueries writeQueries rowsRead rowsWritten }
      dimensions { ${hourly ? "datetimeHour" : "date"} }
    }
  } }
}`;

export const d1StorageQuery = `query DS($a: String!, $db: String!, $from: Date!, $to: Date!) {
  viewer { accounts(filter: { accountTag: $a }) {
    d1StorageAdaptiveGroups(limit: 100, filter: { databaseId: $db, date_geq: $from, date_leq: $to }) {
      max { databaseSizeBytes }
      dimensions { date }
    }
  } }
}`;

export const r2Query = `query R($a: String!, $b: String!, $from: Time!, $to: Time!) {
  viewer { accounts(filter: { accountTag: $a }) {
    storage: r2StorageAdaptiveGroups(limit: 100, filter: { bucketName: $b, datetime_geq: $from, datetime_leq: $to }) {
      max { objectCount payloadSize metadataSize }
      dimensions { datetime }
    }
    ops: r2OperationsAdaptiveGroups(limit: 1000, filter: { bucketName: $b, datetime_geq: $from, datetime_leq: $to }) {
      sum { requests }
      dimensions { actionType }
    }
  } }
}`;

export const durableObjectQuery = `query DO($a: String!, $from: Date!) {
  viewer { accounts(filter: { accountTag: $a }) {
    durableObjectsInvocationsAdaptiveGroups(limit: 1000, filter: { date_geq: $from }) {
      sum { requests }
    }
  } }
}`;

/* ---------- GraphQL 답 풀기 ---------- */

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const optNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** viewer.accounts[0][field] 배열. GraphQL errors가 있으면 첫 문구로 던진다. */
export function groups(answer: unknown, field: string): Json[] {
  const a = obj(answer);
  const errs = a.errors;
  if (Array.isArray(errs) && errs.length) throw new Error(String(obj(errs[0]).message ?? "GraphQL error"));
  const accounts = obj(obj(a.data).viewer).accounts;
  const first = Array.isArray(accounts) ? obj(accounts[0]) : {};
  const list = first[field];
  return Array.isArray(list) ? list.map(obj) : [];
}

export function readWorker(rows: Json[], bucket: Bucket | null, win: Window, previousRequests: number | null) {
  let requests = 0, errors = 0, subrequests = 0;
  let p50: number | null = null, p99: number | null = null;
  const seriesRows: { at: string; a: number; b: number }[] = [];
  for (const r of rows) {
    const s = obj(r.sum);
    requests += num(s.requests);
    errors += num(s.errors);
    subrequests += num(s.subrequests);
    const q = obj(r.quantiles);
    // 묶음마다 따로 나온 분위수: 가장 나쁜 값(큰 값)을 보여 준다.
    const q50 = optNum(q.cpuTimeP50), q99 = optNum(q.cpuTimeP99);
    if (q50 !== null) p50 = Math.max(p50 ?? 0, q50);
    if (q99 !== null) p99 = Math.max(p99 ?? 0, q99);
    if (bucket) seriesRows.push({ at: String(obj(r.dimensions)[DIMENSION[bucket]] ?? ""), a: num(s.requests), b: num(s.errors) });
  }
  // cpuTime 분위수는 마이크로초 단위다.
  const worker: MetricsWorker = {
    requests,
    errors,
    subrequests,
    cpuP50Ms: p50 === null ? null : p50 / 1000,
    cpuP99Ms: p99 === null ? null : p99 / 1000,
    previousRequests,
  };
  return { worker, series: bucket ? toSeries(win, seriesRows) : null };
}

export const sumRequests = (rows: Json[]) => rows.reduce((t, r) => t + num(obj(r.sum).requests), 0);

export function readD1(rows: Json[], hourly: boolean, win: Window, today: string) {
  const series: { at: string; a: number; b: number }[] = [];
  let readToday = 0, writtenToday = 0;
  for (const r of rows) {
    const s = obj(r.sum);
    const d = obj(r.dimensions);
    const at = String((hourly ? d.datetimeHour : d.date) ?? "");
    const rowsRead = num(s.rowsRead), rowsWritten = num(s.rowsWritten);
    series.push({ at, a: rowsRead, b: rowsWritten });
    if (at.slice(0, 10) === today) {
      readToday += rowsRead;
      writtenToday += rowsWritten;
    }
  }
  return { series: toSeries(win, series), readToday, writtenToday };
}

/** 가장 늦은 칸(dimensions[dim])의 max[field]. 순서를 GraphQL에 맡기지 않고 여기서 고른다. */
export function latestMax(rows: Json[], dim: string, field: string): number | null {
  let best: Json | null = null;
  for (const r of rows) if (!best || String(obj(r.dimensions)[dim] ?? "") > String(obj(best.dimensions)[dim] ?? "")) best = r;
  return best ? optNum(obj(best.max)[field]) : null;
}

/** R2 Class A(쓰기·목록) / Class B(읽기). 지우기 등 무료 작업은 넣지 않는다. 모르는 이름은 한도가 작은 A로 센다. */
const R2_CLASS_B = new Set(["HeadBucket", "HeadObject", "GetObject", "UsageSummary", "GetBucketEncryption", "GetBucketLocation", "GetBucketCors", "GetBucketLifecycleConfiguration"]);
const R2_FREE = new Set(["DeleteObject", "DeleteObjects", "DeleteBucket", "AbortMultipartUpload"]);

export function r2Classes(rows: Json[]): { a: number; b: number } {
  let a = 0, b = 0;
  for (const r of rows) {
    const type = String(obj(r.dimensions).actionType ?? "");
    const n = num(obj(r.sum).requests);
    if (R2_FREE.has(type)) continue;
    if (R2_CLASS_B.has(type)) b += n;
    else a += n;
  }
  return { a, b };
}

/* ---------- 경고 ---------- */

export function buildAlerts(input: {
  cloudflare: { configured: boolean; error: string | null };
  targets: MetricsTarget[];
  quotas: MetricsQuota[];
  worker: MetricsWorker | null;
  reportsOverdue: number;
}): MetricsAlert[] {
  const out: MetricsAlert[] = [];
  for (const t of input.targets) {
    if (t.state === "down") out.push({ id: `target-${t.id}`, level: "danger", text: `${t.name} 이상 · ${t.detail}` });
  }
  if (!input.cloudflare.configured) {
    out.push({ id: "cloudflare", level: "warning", text: "Cloudflare 토큰이 없어 지표·무료 한도를 읽지 못해요(CF_ACCOUNT_ID · CF_API_TOKEN)" });
  } else if (input.cloudflare.error) {
    out.push({ id: "cloudflare", level: "warning", text: `Cloudflare 지표 일부를 읽지 못했어요 · ${input.cloudflare.error}` });
  }
  for (const q of input.quotas) {
    if (q.used === null) continue;
    const r = q.used / q.limit;
    if (r >= QUOTA_DANGER) out.push({ id: `quota-${q.id}`, level: "danger", text: `${q.label}이 무료 한도의 ${Math.round(r * 100)}% · 기준 ${QUOTA_DANGER * 100}%` });
    else if (r >= QUOTA_WARN) out.push({ id: `quota-${q.id}`, level: "warning", text: `${q.label}이 무료 한도의 ${Math.round(r * 100)}% · 기준 ${QUOTA_WARN * 100}%` });
  }
  const w = input.worker;
  if (w && w.requests >= ERROR_RATE_MIN_REQUESTS && w.errors / w.requests > ERROR_RATE_WARN) {
    out.push({ id: "error-rate", level: "warning", text: `오류율 ${((w.errors / w.requests) * 100).toFixed(1)}% · 기준 ${ERROR_RATE_WARN * 100}%` });
  }
  if (input.reportsOverdue > 0) {
    out.push({ id: "reports-overdue", level: "warning", text: `${REPORT_OVERDUE_HOURS}시간 넘게 처리 안 한 신고 ${input.reportsOverdue}건` });
  }
  return out.sort((x, y) => (x.level === y.level ? 0 : x.level === "danger" ? -1 : 1));
}

/* ---------- 5xx 기록 ---------- */

export const ERROR_KEEP_DAYS = 7;
export const ERROR_LIST_SIZE = 10;
const ERROR_PATH_MAX = 200;

/** 주소에서 id 자리를 :id로 바꾸고 쿼리는 버린다(개인 정보·검색어가 남지 않게). */
export function errorPath(path: string): string {
  const clean = path.split("?")[0] ?? "";
  return clean
    .split("/")
    .map((seg) => (/^[0-9]+$/.test(seg) || /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(seg) || (seg.length >= 16 && /\d/.test(seg)) ? ":id" : seg))
    .join("/")
    .slice(0, ERROR_PATH_MAX);
}
