// 방문 통계 (Tistory /manage/statistics/blog, measured 2026-11-20): title + "기준" time, the number row, then a box with the picked
// date ("2026.11.20 금" / "2026.11.16 ~ 2026.11.22"), [조회수|방문자] and [일간|주간|월간], the bar chart, and below it
// 검색 · SNS · 기타 · 디바이스 columns, 인기글 and 유입 키워드. Numbers are dummy (button_action.md 8-8, 8-13).
import { useStats } from "@/hooks/use-stats";
import { Link } from "react-router-dom";
import { useState } from "react";
import { Segmented } from "@/ui/components/segmented";
import { DAILY_VIEWS, DAILY_VISITORS, INFLOW_KEYWORDS, ME, POSTS, TODAY, TODAY_DATE } from "@/dummy/blog";
import { INFLOW_DETAIL } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { ManageHead } from "./manage-head";
import { ManageSummary } from "./manage-summary";
import { ManageBarChart, type Bar } from "./manage-bar-chart";

type Metric = "views" | "visitors";
type Period = "day" | "week" | "month";
/** Bars shown at once (21 days on the measured page). */
const WINDOW = 21;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK = 7;
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const dot = (d: Date) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);

export function ManageStatistics() {
  useStats();
  const [metric, setMetric] = useState<Metric>("views");
  const [period, setPeriod] = useState<Period>("day");
  const [end, setEnd] = useState(0); // windows back from the newest
  const [picked, setPicked] = useState<number | null>(null);
  const today = TODAY_DATE;
  const data = metric === "views" ? DAILY_VIEWS : DAILY_VISITORS;
  const weeks = Math.ceil(data.length / WEEK);
  const dayAt = (i: number) => new Date(today.getTime() - (data.length - 1 - i) * DAY_MS);
  const all: (Bar & { head: string })[] = period === "day"
    ? data.map((v, i) => { const d = dayAt(i); return { value: v, label: i === data.length - 1 ? "오늘" : String(d.getDate()), month: undefined, title: dot(d), head: `${dot(d)} ${DOW[d.getDay()]}` }; })
    : period === "week"
      ? Array.from({ length: weeks }, (_, w) => {
        const to = data.length - (weeks - 1 - w) * WEEK, from = Math.max(0, to - WEEK);
        const a = dayAt(from), z = new Date(a.getTime() + (WEEK - 1) * DAY_MS);
        return { value: sum(data.slice(from, to)), label: w === weeks - 1 ? "이번주" : String(a.getDate()), title: `${dot(a)} ~ ${dot(z)}`, head: `${dot(a)} ~ ${dot(z)}` };
      })
      : [...new Set(data.map((_, i) => dayAt(i).getMonth()))].map((m, k, arr) => {
        const vs = data.filter((_, i) => dayAt(i).getMonth() === m);
        return { value: sum(vs), label: k === arr.length - 1 ? "이번달" : `${m + 1}월`, title: `${today.getFullYear()}.${String(m + 1).padStart(2, "0")}`, head: `${today.getFullYear()}.${String(m + 1).padStart(2, "0")}` };
      });
  const stop = Math.max(0, all.length - end * WINDOW), start = Math.max(0, stop - WINDOW);
  const bars: (Bar & { head: string })[] = all.slice(start, stop).map((b, i) => {
    const d = period === "day" ? dayAt(start + i) : null;
    return { ...b, month: d && (i === 0 || d.getDate() === 1) ? `${d.getMonth() + 1}월` : undefined };
  });
  const pick = picked !== null && picked < bars.length ? picked : bars.length - 1;
  const unit = `${period === "day" ? "일간" : period === "week" ? "주간" : "월간"} ${metric === "views" ? "조회수" : "방문자"}`;
  const popular = POSTS.filter((p) => p.userId === ME && p.visibility === "public").sort((a, b) => b.reads - a.reads).slice(0, 5);
  const column = (title: string, rows: [string, number][], pct = false) => (
    <div className="bm-col">
      <p className="bm-col-head"><b>{title}</b><span>{pct ? "" : sum(rows.map((r) => r[1]))}</span></p>
      <ul>{rows.map(([k, v]) => <li key={k}><span>{k}</span><span>{pct ? `${v.toFixed(1)}%` : v}</span></li>)}</ul>
    </div>
  );
  return (
    <section className="bm-page">
      <ManageHead title="방문 통계" right={<span className="bm-when">{TODAY} 기준</span>} />
      <ManageSummary />
      <div className="bm-box bm-stat-box">
        <div className="bm-stat-head">
          <h3>{bars[pick]?.head}</h3>
          <Segmented className="bm-seg" label="그래프 단위" value={metric} onChange={(m) => { setMetric(m); setPicked(null); }} options={[["views", "조회수"], ["visitors", "방문자"]]} />
          <Segmented className="bm-seg" label="기간" value={period} onChange={(p) => { setPeriod(p); setEnd(0); setPicked(null); }} options={[["day", "일간"], ["week", "주간"], ["month", "월간"]]} />
        </div>
        <ManageBarChart bars={bars} picked={pick} onPick={setPicked} unit={unit}
          canPrev={start > 0} canNext={end > 0} onPrev={() => { setEnd(end + 1); setPicked(null); }} onNext={() => { setEnd(end - 1); setPicked(null); }} />
        <p className="bm-muted">유입·디바이스는 최근 7일 기준이에요.</p>
        <div className="bm-cols">
          {column("검색", INFLOW_DETAIL.search)}
          {column("SNS", INFLOW_DETAIL.sns)}
          <div className="bm-col">
            <p className="bm-col-head"><b>기타</b><span>{sum(INFLOW_DETAIL.other.map((r) => r[1]))}</span></p>
            <ul>{INFLOW_DETAIL.other.map(([k, v]) => <li key={k}><span>{k}</span><span>{v}</span></li>)}</ul>
            <Link className="bm-box-button is-block" to={blogHref.manage("statistics/referrer")}>기타 유입 자세히 보기</Link>
          </div>
          {column("디바이스", INFLOW_DETAIL.device, true)}
        </div>
        <div className="bm-stat-list">
          <h4>인기글</h4>
          {popular.length === 0 ? <p className="bm-muted">인기글이 없습니다.</p> : <ol className="bm-rank">{popular.map((p, i) => <li key={p.id}><i>{i + 1}</i><Link to={blogHref.post(p.id)}>{p.title}</Link><b>{p.reads}</b></li>)}</ol>}
          <h4>유입 키워드</h4>
          {INFLOW_KEYWORDS.length === 0 ? <p className="bm-muted">검색 유입 키워드가 없습니다.</p> : <ol className="bm-rank">{INFLOW_KEYWORDS.map(([k, v], i) => <li key={k}><i>{i + 1}</i><span>{k}</span><b>{v}</b></li>)}</ol>}
        </div>
      </div>
    </section>
  );
}
