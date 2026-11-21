// 블로그관리 홈 chart (Tistory, measured 2026-11-20): dashed grid, views as an accent line with white-filled round points,
// visitors as a grey line, one label per day ("10월"/"11월" under the first day of a month), the last day is "오늘".
// Pointing at a day marks its label as a filled pill and shows "일간 조회수 n ▲n | 일간 방문자 n ▲n" next to the point.
import { useState } from "react";

const W = 1000, H = 300, PAD = 16, GRID = 10;

export function ManageLineChart({ views, visitors, days }: { views: number[]; visitors: number[]; days: Date[] }) {
  const last = views.length - 1;
  const [picked, setPicked] = useState(last);
  const max = Math.max(1, ...views, ...visitors);
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / Math.max(1, last);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const line = (vs: number[]) => vs.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const diff = (vs: number[]) => vs[picked] - (vs[picked - 1] ?? 0);
  const sign = (n: number) => (n > 0 ? "▲" : n < 0 ? "▼" : "▲");
  return (
    <figure className="bm-chart">
      <div className="bm-chart-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          {Array.from({ length: GRID }, (_, i) => <line key={i} className="bm-chart-grid" x1={0} x2={W} y1={PAD + (i * (H - PAD * 2)) / (GRID - 1)} y2={PAD + (i * (H - PAD * 2)) / (GRID - 1)} />)}
          <polyline className="bm-chart-line is-sub" points={line(visitors)} />
          <polyline className="bm-chart-line" points={line(views)} />
        </svg>
        {views.map((v, i) => (
          <button key={i} type="button" className={`bm-chart-point${i === picked ? " is-on" : ""}`} style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(v) / H) * 100}%` }}
            aria-label={`${days[i].getMonth() + 1}월 ${days[i].getDate()}일 조회수 ${v}, 방문자 ${visitors[i]}`} aria-pressed={i === picked}
            onMouseEnter={() => setPicked(i)} onFocus={() => setPicked(i)} onClick={() => setPicked(i)} />
        ))}
        <div className={`bm-chart-tip${picked > last / 2 ? " is-left" : ""}`} style={{ left: `${(x(picked) / W) * 100}%`, top: `${(y(views[picked]) / H) * 100}%` }} role="status">
          <div><small>일간 조회수 <i className="is-main" aria-hidden /></small><b>{views[picked]}</b><em>{sign(diff(views))}{Math.abs(diff(views))}</em></div>
          <div><small>일간 방문자 <i aria-hidden /></small><b>{visitors[picked]}</b><em>{sign(diff(visitors))}{Math.abs(diff(visitors))}</em></div>
        </div>
      </div>
      <figcaption className="bm-chart-days">
        {days.map((d, i) => (
          <span key={i} style={{ left: `${(x(i) / W) * 100}%` }}>
            <b className={i === picked ? "is-on" : undefined}>{i === last ? "오늘" : d.getDate()}</b>
            {(i === 0 || d.getDate() === 1) && <small>{d.getMonth() + 1}월</small>}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
