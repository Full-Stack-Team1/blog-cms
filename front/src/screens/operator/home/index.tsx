// 운영 홈(모니터링). 들어오자마자 ① 서비스 상태 ② 경고
// ③ 핵심 지표 ④ 그래프 ⑤ 무료 한도 ⑥ 처리할 일 ⑦ 최근 오류를 본다. 발행 전 검수가 없어 검수 큐는 뺐다.
// Values come from GET /api/admin/metrics (the server keeps them for a minute). Example numbers are for local account mode only;
// a failed request (429, network) never shows them: it says why, offers [다시 시도], and keeps numbers already read for this period (#607).
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/ui/lib/cn";
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { HomeChartCard } from "./home-chart";
import {
  exampleHome,
  fromMetrics,
  HOME_RANGES,
  QUOTA_DANGER,
  QUOTA_WARN,
  REFRESH_CHOICES,
  type AdminMetrics,
  type HomeQuota,
  type HomeRange,
  type OperatorHomeData,
  type RefreshSeconds,
} from "./home-data";

const SECOND_MS = 1000;

type HomeResult = { ok: true; data: OperatorHomeData } | { ok: false; error: string };

async function loadHome(range: HomeRange): Promise<HomeResult> {
  if (usesLocalAuth()) return { ok: true, data: { ...exampleHome(range), notice: "로컬 계정 모드라 서버 지표 대신 예시 값을 보여 줘요" } };
  const r = await api<AdminMetrics>("GET", `/api/admin/metrics?range=${range}`);
  if (r.ok && r.data) return { ok: true, data: fromMetrics(r.data) };
  return { ok: false, error: r.error ?? "잠시 후 다시 시도해 주세요." };
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-muted text-xs">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const pct = (q: HomeQuota) => q.used / q.limit;
const fmt = (v: number) => v.toLocaleString("ko-KR");

function QuotaRow({ q }: { q: HomeQuota }) {
  const r = pct(q);
  const level = r >= QUOTA_DANGER ? "danger" : r >= QUOTA_WARN ? "warning" : "ok";
  return (
    <div>
      <div className="flex justify-between gap-2 text-xs">
        <span>{q.label}</span>
        <span className={cn(level === "ok" ? "text-muted-foreground" : level === "warning" ? "text-amber-700" : "text-destructive")}>
          {Math.round(r * 100)}% · {fmt(q.used)}/{fmt(q.limit)}
          {q.unit}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", level === "ok" ? "bg-brand-500" : level === "warning" ? "bg-amber-500" : "bg-red-500")}
          style={{ width: `${Math.min(100, Math.max(1, r * 100))}%` }}
        />
      </div>
    </div>
  );
}

export function OperatorHome() {
  const [range, setRange] = useState<HomeRange>("24h");
  const [refresh, setRefresh] = useState<RefreshSeconds>(60);
  const [shown, setShown] = useState<{ range: HomeRange; data: OperatorHomeData } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(
    (alive: () => boolean = () => true) => {
      setLoading(true);
      void loadHome(range).then((r) => {
        if (!alive()) return;
        if (r.ok) setShown({ range, data: r.data });
        setError(r.ok ? null : r.error);
        setLoading(false);
      });
    },
    [range]
  );

  useEffect(() => {
    let on = true;
    reload(() => on);
    const timer = refresh ? window.setInterval(() => reload(() => on), refresh * SECOND_MS) : undefined;
    return () => {
      on = false;
      window.clearInterval(timer);
    };
  }, [reload, refresh]);

  const nextRefresh = () => setRefresh(REFRESH_CHOICES[(REFRESH_CHOICES.indexOf(refresh) + 1) % REFRESH_CHOICES.length]);

  // Numbers of another period are not this period's numbers, so a failed period change shows the failure, not the old ones.
  const data = shown && (shown.range === range || !error) ? shown.data : null;

  return (
    <div className="flex flex-col gap-5 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">운영 홈</h1>
          <p className="text-xs text-muted-foreground">
            {data ? `마지막 갱신 ${data.updatedAt}` : "아직 받은 지표가 없어요"}
            {data?.deploy ? ` · 배포 ${data.deploy.version} (${data.deploy.at})` : ""}
            {data?.example ? " · 예시 데이터" : ""}
            {loading ? " · 갱신 중" : ""}
          </p>
          {data?.notice ? <p className="text-xs text-amber-700">{data.notice}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex overflow-hidden rounded-md border text-xs" role="group" aria-label="기간">
            {HOME_RANGES.map((r) => (
              <button
                aria-pressed={range === r.id}
                className={cn("px-2.5 py-1.5 whitespace-nowrap", range === r.id ? "bg-muted font-semibold" : "hover:bg-muted")}
                key={r.id}
                onClick={() => setRange(r.id)}
                type="button"
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button disabled={loading} onClick={() => reload()} size="sm" variant="outline">
            지금 갱신
          </Button>
          <Button onClick={nextRefresh} size="sm" variant="outline">
            <RefreshCw aria-hidden />
            {refresh ? `${refresh}초` : "자동 끔"}
          </Button>
        </div>
      </div>

      {error && data ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-amber-700 text-sm" role="alert">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">새 지표를 불러오지 못해 {data.updatedAt} 값을 보여 줘요. {error}</span>
          <Button disabled={loading} onClick={() => reload()} size="sm" variant="outline">다시 시도</Button>
        </div>
      ) : null}
      {data ? <HomeBody data={data} range={range} /> : error ? <LoadFailed error={error} onRetry={() => reload()} title="지표를 불러오지 못했어요" />
        : <p className="text-sm text-muted-foreground">불러오는 중…</p>}
    </div>
  );
}

function HomeBody({ data, range }: { data: OperatorHomeData; range: HomeRange }) {
  return (
    <>
      <Section n={1} title="서비스 상태">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {data.targets.map((t) => (
            <div className="rounded-xl border bg-card px-3.5 py-3" key={t.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm break-keep">{t.name}</span>
                <Badge
                  className={cn("shrink-0", t.state === "up" ? "bg-green-50 text-green-600" : t.state === "down" ? "bg-red-50 text-destructive" : "bg-muted text-muted-foreground")}
                  variant="secondary"
                >
                  {t.state === "up" ? "UP" : t.state === "down" ? "DOWN" : "OFF"}
                </Badge>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{t.detail}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section n={2} title={data.alerts.length ? `경고 ${data.alerts.length}건` : "경고"}>
        {data.alerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-600">
            <CheckCircle2 aria-hidden className="size-4" />
            경고 없음
          </div>
        ) : (
          data.alerts.map((a) => (
            <div
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm",
                a.level === "danger" ? "bg-red-50 text-destructive" : "bg-amber-50 text-amber-700"
              )}
              key={a.id}
            >
              {a.level === "danger" ? <AlertOctagon aria-hidden className="size-4" /> : <AlertTriangle aria-hidden className="size-4" />}
              {a.text}
            </div>
          ))
        )}
      </Section>

      <Section n={3} title={`핵심 지표 (${HOME_RANGES.find((r) => r.id === range)?.label})`}>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {data.kpis.map((k) => (
            <div className="rounded-xl border bg-card px-3.5 py-3" key={k.id}>
              <div className="text-xs text-muted-foreground">{k.label}</div>
              <div className="text-xl font-bold tabular-nums">{k.value}</div>
              <div className={cn("text-xs", k.tone === "good" ? "text-green-600" : k.tone === "bad" ? "text-destructive" : "text-muted-foreground")}>
                {k.note}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section n={4} title="그래프">
        <div className="grid gap-2 md:grid-cols-2">
          {data.charts.length ? (
            data.charts.map((c) => <HomeChartCard chart={c} key={c.id} />)
          ) : (
            <p className="text-sm text-muted-foreground">Cloudflare 지표를 읽지 못해 그래프가 없어요.</p>
          )}
        </div>
      </Section>

      <Section n={5} title="무료 한도 사용량">
        <div className="grid gap-x-5 gap-y-3 rounded-xl border bg-card p-4 md:grid-cols-2">
          {data.quotas.length ? (
            data.quotas.map((q) => <QuotaRow key={q.id} q={q} />)
          ) : (
            <p className="text-sm text-muted-foreground">Cloudflare 지표를 읽지 못해 사용량을 알 수 없어요.</p>
          )}
        </div>
      </Section>

      <Section n={6} title="처리할 일 · 블로그 현황">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {data.todos.map((t) => (
            <Link className="rounded-xl border bg-card px-3.5 py-3 hover:bg-muted" key={t.id} to={t.href}>
              <div className="text-xs text-muted-foreground">{t.label}</div>
              <div className="text-xl font-bold tabular-nums">{t.value}</div>
              <div className={cn("text-xs", t.urgent ? "text-destructive" : "text-muted-foreground")}>{t.note}</div>
            </Link>
          ))}
        </div>
      </Section>

      <Section n={7} title="최근 오류">
        <div className="overflow-x-auto rounded-xl border bg-card px-3.5 text-xs">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 font-normal">시각</th>
                <th className="py-2 font-normal">코드</th>
                <th className="py-2 font-normal">주소</th>
                <th className="py-2 text-right font-normal">횟수</th>
              </tr>
            </thead>
            <tbody>
              {data.errors.length === 0 ? (
                <tr>
                  <td className="py-3 text-muted-foreground" colSpan={4}>
                    이 기간에 5xx 오류가 없어요.
                  </td>
                </tr>
              ) : null}
              {data.errors.map((e) => (
                <tr className="border-b last:border-b-0" key={e.id}>
                  <td className="py-2">{e.at}</td>
                  <td className="py-2 text-destructive">{e.status}</td>
                  <td className="py-2 font-mono">{e.path}</td>
                  <td className="py-2 text-right tabular-nums">{e.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
