// 운영 홈 지표: 기간 · 칸 나누기 · GraphQL 답 풀기 · R2 등급 · 경고 · 오류 주소 (api/admin-metrics.ts).
import { describe, expect, it } from "vitest";
import type { MetricsQuota, MetricsTarget } from "@api/admin-metrics";
import { ApiError } from "../src/http/errors";
import {
  FREE_LIMITS,
  buildAlerts,
  errorPath,
  groups,
  latestMax,
  parseRange,
  r2Classes,
  rangeWindow,
  readD1,
  readWorker,
  sumRequests,
  toSeries,
} from "../src/routes/admin-metrics-schema";

const NOW = new Date("2026-12-10T03:42:10Z");

describe("parseRange", () => {
  it("defaults to 24h and takes the four ranges", () => {
    expect(parseRange(undefined)).toBe("24h");
    for (const r of ["1h", "24h", "7d", "30d"]) expect(parseRange(r)).toBe(r);
  });
  it("refuses anything else with 400", () => {
    for (const bad of ["2h", "", 7, ["24h"]]) expect(() => parseRange(bad)).toThrow(ApiError);
  });
});

describe("rangeWindow", () => {
  it("1h = 13 five-minute slots ending in the current one", () => {
    const w = rangeWindow("1h", NOW);
    expect(w.bucket).toBe("fiveMinutes");
    expect(w.slots[0]).toBe("2026-12-10T02:40:00Z");
    expect(w.slots.at(-1)).toBe("2026-12-10T03:40:00Z");
    expect(w.slots).toHaveLength(13);
  });
  it("24h = hourly slots with Korean-time labels", () => {
    const w = rangeWindow("24h", NOW);
    expect(w.bucket).toBe("hour");
    expect(w.slots).toHaveLength(25);
    expect(w.labels.at(-1)).toBe("12:00");
  });
  it("7d and 30d are days; the previous window is the same length before", () => {
    const w = rangeWindow("7d", NOW);
    expect(w.bucket).toBe("day");
    expect(w.slots).toHaveLength(8);
    expect(w.start.getTime() - w.prevStart.getTime()).toBe(7 * 86_400_000);
    expect(rangeWindow("30d", NOW).slots).toHaveLength(31);
  });
});

describe("toSeries", () => {
  it("puts each row in the slot it starts in and sums repeats; dates count as midnight UTC", () => {
    const w = rangeWindow("7d", NOW);
    const s = toSeries(w, [
      { at: "2026-12-10", a: 5, b: 1 },
      { at: "2026-12-10T01:00:00Z", a: 2, b: 0 },
      { at: "2026-12-01", a: 99, b: 99 },
    ]);
    expect(s.a.at(-1)).toBe(7);
    expect(s.b.at(-1)).toBe(1);
    expect(s.a.reduce((x, y) => x + y)).toBe(7);
  });
});

const answer = (field: string, rows: unknown[]) => ({ data: { viewer: { accounts: [{ [field]: rows }] } } });

describe("groups", () => {
  it("reads viewer.accounts[0][field]", () => {
    expect(groups(answer("x", [{ sum: { requests: 1 } }]), "x")).toHaveLength(1);
    expect(groups({}, "x")).toEqual([]);
  });
  it("throws the first GraphQL error", () => {
    expect(() => groups({ errors: [{ message: "unknown field" }] }, "x")).toThrow("unknown field");
  });
});

describe("readWorker", () => {
  it("sums requests and errors, keeps the worst CPU quantiles in ms and fills the series", () => {
    const w = rangeWindow("24h", NOW);
    const rows = groups(
      answer("workersInvocationsAdaptive", [
        { sum: { requests: 100, errors: 2, subrequests: 5 }, quantiles: { cpuTimeP50: 1500, cpuTimeP99: 9000 }, dimensions: { datetimeHour: "2026-12-10T03:00:00Z" } },
        { sum: { requests: 50, errors: 0, subrequests: 1 }, quantiles: { cpuTimeP50: 1000, cpuTimeP99: 12000 }, dimensions: { datetimeHour: "2026-12-10T02:00:00Z" } },
      ]),
      "workersInvocationsAdaptive",
    );
    const { worker, series } = readWorker(rows, "hour", w, 120);
    expect(worker).toEqual({ requests: 150, errors: 2, subrequests: 6, cpuP50Ms: 1.5, cpuP99Ms: 12, previousRequests: 120 });
    expect(series?.a.slice(-2)).toEqual([50, 100]);
  });
  it("without a time bucket gives totals only", () => {
    const { series, worker } = readWorker([{ sum: { requests: 3 } }], null, rangeWindow("1h", NOW), null);
    expect(series).toBeNull();
    expect(worker.cpuP99Ms).toBeNull();
  });
});

describe("readD1", () => {
  it("counts today's rows (UTC) for the quota and every row for the chart", () => {
    const w = rangeWindow("7d", NOW);
    const rows = [
      { sum: { rowsRead: 1000, rowsWritten: 10 }, dimensions: { date: "2026-12-10" } },
      { sum: { rowsRead: 500, rowsWritten: 5 }, dimensions: { date: "2026-12-09" } },
    ];
    const d = readD1(rows, false, w, "2026-12-10");
    expect(d.readToday).toBe(1000);
    expect(d.writtenToday).toBe(10);
    expect(d.series.a.slice(-2)).toEqual([500, 1000]);
  });
});

describe("latestMax · sumRequests", () => {
  it("picks the newest row whatever order GraphQL used", () => {
    const rows = [
      { max: { databaseSizeBytes: 10 }, dimensions: { date: "2026-12-08" } },
      { max: { databaseSizeBytes: 30 }, dimensions: { date: "2026-12-10" } },
      { max: { databaseSizeBytes: 20 }, dimensions: { date: "2026-12-09" } },
    ];
    expect(latestMax(rows, "date", "databaseSizeBytes")).toBe(30);
    expect(latestMax([], "date", "databaseSizeBytes")).toBeNull();
    expect(sumRequests([{ sum: { requests: 2 } }, { sum: { requests: 3 } }, {}])).toBe(5);
  });
});

describe("r2Classes", () => {
  it("splits Class A and B and skips free deletes; unknown names count as A", () => {
    const row = (actionType: string, requests: number) => ({ sum: { requests }, dimensions: { actionType } });
    expect(r2Classes([row("PutObject", 3), row("GetObject", 10), row("HeadObject", 2), row("DeleteObject", 7), row("NewThing", 1)])).toEqual({ a: 4, b: 12 });
  });
});

describe("buildAlerts", () => {
  const up: MetricsTarget = { id: "d1", name: "D1 DB", state: "up", detail: "8ms" };
  const quota = (used: number): MetricsQuota => ({ id: "d1-rows-read", label: "D1 읽은 행 (오늘)", used, limit: FREE_LIMITS.d1RowsReadPerDay, unit: "행" });
  const base = { cloudflare: { configured: true, error: null }, targets: [up], quotas: [], worker: null, reportsOverdue: 0 };

  it("is empty when all is well", () => {
    expect(buildAlerts(base)).toEqual([]);
  });
  it("down targets and quotas over 95% are danger; 80% is a warning; danger first", () => {
    const a = buildAlerts({
      ...base,
      targets: [up, { id: "odsay", name: "ODsay", state: "down", detail: "오늘 한도 다 씀" }],
      quotas: [quota(4_100_000), { ...quota(4_900_000), id: "d1-rows-written" }],
    });
    expect(a.map((x) => x.level)).toEqual(["danger", "danger", "warning"]);
    expect(a[2].text).toContain("82%");
  });
  it("warns about no token, a high error rate (only with enough requests) and late reports", () => {
    const worker = { requests: 1000, errors: 20, subrequests: 0, cpuP50Ms: null, cpuP99Ms: null, previousRequests: null };
    const a = buildAlerts({ ...base, cloudflare: { configured: false, error: null }, worker, reportsOverdue: 2 });
    expect(a.map((x) => x.id)).toEqual(["cloudflare", "error-rate", "reports-overdue"]);
    expect(buildAlerts({ ...base, worker: { ...worker, requests: 50, errors: 10 } })).toEqual([]);
  });
});

describe("errorPath", () => {
  it("drops the query and turns ids into :id", () => {
    expect(errorPath("/api/places/route?mode=transit&from=1,2")).toBe("/api/places/route");
    expect(errorPath("/api/posts/7f1c2d3e-1111-4222-8333-944455556666/comments")).toBe("/api/posts/:id/comments");
    expect(errorPath("/api/comments/123")).toBe("/api/comments/:id");
    expect(errorPath("/api/users/abc123def456ghi789/blocks")).toBe("/api/users/:id/blocks");
    expect(errorPath("/api/media/images")).toBe("/api/media/images");
  });
});
