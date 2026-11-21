// Stats line chart (photo mine 10·11): 3 grid lines (0, half, max), the line, and a circle on the picked point. Sized by viewBox, so it follows the width.
const W = 320, H = 140, PAD = 8;
/** Horizontal grid lines at 0, half and the top value. */
const GRID = [0, 0.5, 1];
/** At most this many day labels, so they do not overlap. */
const MAX_LABELS = 7;
/** Radius of the picked point (viewBox units). */
const DOT_R = 4;

export function LineChart({ values, labels, picked, label }: { values: number[]; labels: string[]; picked: number; label: string }) {
  const max = Math.max(1, ...values);
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / Math.max(1, values.length - 1);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const tick = Math.max(1, Math.ceil(values.length / MAX_LABELS));
  return (
    <figure className="bl-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
        {GRID.map((r) => <line key={r} className="bl-chart-grid" x1={0} x2={W} y1={y(max * r)} y2={y(max * r)} />)}
        <text className="bl-chart-axis" x={0} y={y(max) - 2}>{max}</text>
        <text className="bl-chart-axis" x={0} y={y(max / 2) - 2}>{Math.round(max / 2)}</text>
        <line className="bl-chart-cursor" x1={x(picked)} x2={x(picked)} y1={PAD} y2={H - PAD} />
        <polyline className="bl-chart-line" points={points} />
        <circle className="bl-chart-dot" cx={x(picked)} cy={y(values[picked] ?? 0)} r={DOT_R} />
      </svg>
      <figcaption className="bl-chart-labels">
        {labels.map((l, i) => (i % tick === 0 || i === labels.length - 1) && <span key={l + i} className={i === picked ? "is-on" : undefined} style={{ left: `${(x(i) / W) * 100}%` }}>{l}</span>)}
      </figcaption>
    </figure>
  );
}
