// 방문 통계 chart (Tistory, measured 2026-11-20): dashed grid, one grey bar per day/week/month, the picked bar darker with a
// "일간 조회수 n ▲n" box above it, labels below (month under the first one and the 1st), the picked label as a filled pill,
// and ‹ › at both ends to move the window.
const GRID = 10;

export type Bar = { label: string; month?: string; value: number; title: string };

export function ManageBarChart({ bars, picked, onPick, unit, canPrev, canNext, onPrev, onNext }: {
  bars: Bar[]; picked: number; onPick: (i: number) => void; unit: string;
  canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const cur = bars[picked];
  const diff = cur ? cur.value - (bars[picked - 1]?.value ?? 0) : 0;
  return (
    <figure className="bm-bars">
      <div className="bm-bars-plot">
        {Array.from({ length: GRID }, (_, i) => <i key={i} className="bm-bars-grid" style={{ top: `${(i / (GRID - 1)) * 100}%` }} aria-hidden />)}
        {bars.map((b, i) => (
          <button key={b.title} type="button" className={`bm-bar${i === picked ? " is-on" : ""}`} style={{ left: `${((i + 0.5) / bars.length) * 100}%`, height: `${(b.value / max) * 100}%` }}
            aria-label={`${b.title} ${unit} ${b.value}`} aria-pressed={i === picked} onClick={() => onPick(i)} onMouseEnter={() => onPick(i)} />
        ))}
        {cur && (
          <div className={`bm-chart-tip is-bar${picked > bars.length / 2 ? " is-left" : ""}`} style={{ left: `${((picked + 0.5) / bars.length) * 100}%`, top: `${100 - (cur.value / max) * 100}%` }} role="status">
            <div><small>{unit}</small><b>{cur.value}</b><em>{diff < 0 ? "▼" : "▲"}{Math.abs(diff)}</em></div>
          </div>
        )}
      </div>
      <figcaption className="bm-bars-days">
        <button type="button" className="bm-page-arrow" aria-label="이전" disabled={!canPrev} onClick={onPrev}>‹</button>
        <span className="bm-bars-labels">
          {bars.map((b, i) => (
            <span key={b.title} style={{ left: `${((i + 0.5) / bars.length) * 100}%` }}><b className={i === picked ? "is-on" : undefined}>{b.label}</b>{b.month && <small>{b.month}</small>}</span>
          ))}
        </span>
        <button type="button" className="bm-page-arrow" aria-label="다음" disabled={!canNext} onClick={onNext}>›</button>
      </figcaption>
    </figure>
  );
}
