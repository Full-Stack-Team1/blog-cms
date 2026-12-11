// 운영 홈 그래프(선·막대). 라이브러리 없이 SVG로 그리고, 색은 운영자 테마 토큰을 따른다.
// 첫 번째 줄은 브랜드색 실선(아래 옅게 채움), 두 번째 줄은 점선(선 그래프) 또는 두 번째 막대 색.
// 마우스를 올린 자리의 값 하나만 보여 준다: 선 그래프는 마우스와 가장 가까운 선의 그 칸 값, 막대 그래프는 마우스 아래 막대 값.
// 선 그래프는 값을 그 점 바로 옆에, 막대 그래프는 그래프 위 빈 줄에서 그 막대 위치에 작은 글씨로 띄워 그래프를 가리지 않는다. 키보드는 그래프에 초점을 두고 ←·→(칸) ↑·↓(줄).
import { type KeyboardEvent, type PointerEvent, useState } from "react";
import { cn } from "@/ui/lib/cn";
import type { HomeChart } from "./home-data";

const W = 320;
const H = 120;
const PAD = 4;
const GRID = [0, 0.5, 1];
const MAX_LABELS = 6;
/** 막대 묶음 안에서 막대가 차지하는 비율. */
const BAR_FILL = 0.7;
/** 값 글씨가 그래프 밖으로 나가지 않게, 가장자리에서는 한쪽으로 붙인다(%). */
const EDGE = 12;
/** 점이 그래프 위쪽 이만큼(%) 안에 있으면 값 글씨를 점 아래에 둔다. */
const TOP_ROOM = 22;

const LINE_STROKE = ["stroke-brand-500", "stroke-red-500"];
const AREA_FILL = ["fill-brand-500/10", "fill-transparent"];
const BAR_COLOR = ["fill-brand-500", "fill-amber-500"];
const SWATCH = ["bg-brand-500", "bg-amber-500"];
const DOT = ["bg-brand-500", "bg-red-500"];

type Hover = { k: number; i: number };

export function HomeChartCard({ chart }: { chart: HomeChart }) {
  const max = Math.max(1, ...chart.series.flatMap((s) => s.values));
  const n = Math.max(1, chart.labels.length);
  const m = Math.max(1, chart.series.length);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const tick = Math.max(1, Math.ceil(n / MAX_LABELS));
  const summary = chart.series.map((s) => `${s.label} 최대 ${Math.max(...s.values)}`).join(", ");
  const [hover, setHover] = useState<Hover | null>(null);

  const slot = (W - PAD * 2) / n;
  const bw = (slot * BAR_FILL) / m;
  const lineX = (k: number) => PAD + (k * (W - PAD * 2)) / Math.max(1, n - 1);
  const barX = (k: number, i: number) => PAD + k * slot + (slot * (1 - BAR_FILL)) / 2 + i * bw;
  const value = (h: Hover) => chart.series[h.i]?.values[h.k] ?? 0;
  /** 값 글씨를 붙일 자리(viewBox 단위): 선은 점, 막대는 막대 윗변 가운데. */
  const anchor = (h: Hover) => ({ x: chart.kind === "line" ? lineX(h.k) : barX(h.k, h.i) + bw / 2, y: y(value(h)) });

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * W;
    const py = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)) * H;
    if (chart.kind === "line") {
      const k = Math.min(n - 1, Math.max(0, Math.round(((px - PAD) / (W - PAD * 2)) * (n - 1))));
      // 그 칸에서 마우스와 세로로 가장 가까운 선.
      let i = 0;
      chart.series.forEach((s, j) => {
        if (Math.abs(y(s.values[k] ?? 0) - py) < Math.abs(y(chart.series[i].values[k] ?? 0) - py)) i = j;
      });
      setHover({ k, i });
      return;
    }
    const k = Math.min(n - 1, Math.max(0, Math.floor((px - PAD) / slot)));
    // 묶음 안에서 마우스 아래(없으면 가장 가까운) 막대.
    const i = Math.min(m - 1, Math.max(0, Math.floor((px - barX(k, 0)) / bw)));
    setHover({ k, i });
  };
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const h = hover ?? { k: 0, i: 0 };
    const move: Record<string, Hover> = {
      ArrowLeft: { k: Math.max(0, h.k - 1), i: h.i },
      ArrowRight: { k: Math.min(n - 1, h.k + 1), i: h.i },
      ArrowUp: { k: h.k, i: Math.max(0, h.i - 1) },
      ArrowDown: { k: h.k, i: Math.min(m - 1, h.i + 1) },
    };
    if (!move[e.key]) return;
    e.preventDefault();
    setHover(hover ? move[e.key] : h);
  };

  const label = (h: Hover) => `${chart.labels[h.k]} · ${chart.series[h.i]?.label} ${value(h).toLocaleString("ko-KR")}`;
  const at = hover ? anchor(hover) : null;
  const left = at ? (at.x / W) * 100 : 0;
  const top = at ? (at.y / H) * 100 : 0;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-1 text-sm font-semibold">{chart.title}</div>
      <div className="mb-2 flex gap-3 text-xs text-muted-foreground">
        {chart.series.map((s, i) => (
          <span className="flex items-center gap-1" key={s.id}>
            {chart.kind === "line" && i === 1 ? (
              <span className="w-3 border-t-2 border-dashed border-red-500" />
            ) : (
              <span className={cn("size-2.5 rounded-sm", chart.kind === "line" ? "bg-brand-500" : SWATCH[i])} />
            )}
            {s.label}
          </span>
        ))}
      </div>
      {chart.kind === "bar" ? (
        // 막대는 위 끝까지 닿아 값 글씨가 막대를 가리므로, 그래프 위에 값만 쓰는 줄을 둔다.
        <div className="relative h-5">
          {hover && at ? (
            <span
              aria-live="polite"
              className={cn(
                "pointer-events-none absolute top-0 rounded bg-foreground/85 px-1.5 py-0.5 text-xs whitespace-nowrap text-background tabular-nums",
                left < EDGE ? "" : left > 100 - EDGE ? "-translate-x-full" : "-translate-x-1/2"
              )}
              role="status"
              style={{ left: `${left}%` }}
            >
              {label(hover)}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        aria-label={`${chart.title}: ${summary}. ←·→로 칸, ↑·↓로 줄을 바꿔 값을 봐요.`}
        className="relative outline-none"
        onBlur={() => setHover(null)}
        onKeyDown={step}
        onPointerLeave={() => setHover(null)}
        onPointerMove={pick}
        role="group"
        tabIndex={0}
      >
        <svg aria-hidden className="h-32 w-full" preserveAspectRatio="none" viewBox={`0 0 ${W} ${H}`}>
          {GRID.map((r) => (
            <line className="stroke-border" key={r} vectorEffect="non-scaling-stroke" x1={0} x2={W} y1={y(max * r)} y2={y(max * r)} />
          ))}
          {chart.kind === "line"
            ? chart.series.map((s, i) => {
                const pts = s.values.map((v, k) => `${lineX(k)},${y(v)}`).join(" ");
                return (
                  <g key={s.id}>
                    <polygon className={AREA_FILL[i]} points={`${lineX(0)},${H - PAD} ${pts} ${lineX(s.values.length - 1)},${H - PAD}`} />
                    <polyline
                      className={cn("fill-none", LINE_STROKE[i])}
                      points={pts}
                      strokeDasharray={i === 1 ? "4 3" : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })
            : chart.labels.map((label, k) => (
                <g key={`${label}-${k}`}>
                  {chart.series.map((s, i) => (
                    <rect
                      className={cn(BAR_COLOR[i], hover && !(hover.k === k && hover.i === i) && "opacity-50")}
                      height={H - PAD - y(s.values[k] ?? 0)}
                      key={s.id}
                      rx={1}
                      width={bw}
                      x={barX(k, i)}
                      y={y(s.values[k] ?? 0)}
                    />
                  ))}
                </g>
              ))}
        </svg>
        {hover && at && chart.kind === "line" ? (
          <span
            aria-hidden
            className={cn("pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card", DOT[hover.i])}
            style={{ left: `${left}%`, top: `${top}%` }}
          />
        ) : null}
        {hover && at && chart.kind === "line" ? (
          <span
            aria-live="polite"
            className={cn(
              "pointer-events-none absolute z-10 rounded bg-foreground/85 px-1.5 py-0.5 text-xs whitespace-nowrap text-background tabular-nums",
              left < EDGE ? "" : left > 100 - EDGE ? "-translate-x-full" : "-translate-x-1/2",
              top < TOP_ROOM ? "mt-2" : "-mt-2 -translate-y-full"
            )}
            role="status"
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            {label(hover)}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        {chart.labels.map((l, k) => (k % tick === 0 ? <span key={`${l}-${k}`}>{l}</span> : null))}
      </div>
    </div>
  );
}
