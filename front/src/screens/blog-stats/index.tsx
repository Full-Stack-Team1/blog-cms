// Stats (photo mine 9~14): tabs 일간현황 · 방문분석 · 사용자분석 · 순위, sub-tabs, ‹ date 📅 ›, day/week/month, chart, table.
// Numbers are dummy (DAILY_VIEWS). Naver-only parts (Creator Advisor button, blue notice band) were left out. Real counting: button_action.md 8-8.
import { useStats } from "@/hooks/use-stats";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENTS, DAILY_VIEWS, ME, POSTS, TODAY_DATE, TODAY_STATS, USER_BARS, VISIT_SPLIT } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { Segmented } from "@/ui/components/segmented";
import { PageHead } from "@/components/blog/page-head";
import { LineChart } from "@/components/blog/line-chart";

const TABS = {
  daily: { label: "일간현황", subs: [] as string[] },
  visit: { label: "방문분석", subs: ["조회수", "순방문자수", "방문횟수", "평균방문횟수", "재방문율"] },
  user: { label: "사용자분석", subs: ["유입분석", "시간대분석", "성별연령별분포", "기기별 분포", "이웃방문현황"] },
  rank: { label: "순위", subs: ["조회수순위", "공감수순위", "댓글수순위"] },
};
type Tab = keyof typeof TABS;
type Period = "day" | "week" | "month";
const PERIOD: Record<Period, string> = { day: "일간", week: "주간", month: "월간" };
const DAY_MS = 24 * 60 * 60 * 1000;
/** Bars in the weekly and monthly charts, and days in a week. */
const WEEKS = 4, MONTHS = 6, WEEK = 7;
const fmt = (d: Date) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}.`;

export function StatsPage({ back: backHref = blogHref.blog(ME) }: { back?: string }) {
  useStats();
  const [tab, setTab] = useState<Tab>("daily");
  const [sub, setSub] = useState(0);
  const [period, setPeriod] = useState<Period>("day");
  const [back, setBack] = useState(0); // days before today
  const [calendar, setCalendar] = useState(false);
  const today = TODAY_DATE;
  const day = new Date(today.getTime() - back * DAY_MS);
  const last = DAILY_VIEWS.length - 1;
  const idx = Math.max(0, last - back);
  // Series for the chosen period, ending at the chosen day.
  const series = period === "day"
    ? DAILY_VIEWS.slice(0, idx + 1).slice(-15).map((v, i, a) => ({ v, l: `${new Date(day.getTime() - (a.length - 1 - i) * DAY_MS).getDate()}일` }))
    : period === "week"
      ? Array.from({ length: WEEKS }, (_, w) => ({ v: DAILY_VIEWS.slice(Math.max(0, idx - (WEEKS - 1 - w) * WEEK - (WEEK - 1)), idx - (WEEKS - 1 - w) * WEEK + 1).reduce((s, n) => s + n, 0), l: `${w + 1}주` }))
      : Array.from({ length: MONTHS }, (_, m) => ({ v: m === MONTHS - 1 ? DAILY_VIEWS.reduce((s, n) => s + n, 0) : 0, l: `${((today.getMonth() - (MONTHS - 1) + m + 12) % 12) + 1}월` }));
  const picked = series.length - 1;
  const myPosts = POSTS.filter((p) => p.userId === ME);
  const subs = TABS[tab].subs;

  const dateNav = (
    <div className="bl-date-nav">
      <button type="button" aria-label="이전 날짜" disabled={back >= last} onClick={() => setBack(back + 1)}><ChevronLeft size={icon.xl} aria-hidden /></button>
      <span>{fmt(day)}</span>
      <button type="button" aria-label="달력 열기" aria-expanded={calendar} className={calendar ? "is-on" : undefined} onClick={() => setCalendar(!calendar)}><CalendarDays size={icon.xl} aria-hidden /></button>
      <button type="button" aria-label="다음 날짜" disabled={back === 0} onClick={() => setBack(back - 1)}><ChevronRight size={icon.xl} aria-hidden /></button>
      {calendar && (
        <div className="bl-calendar" role="dialog" aria-label="날짜 고르기">
          <p><button type="button" className="bl-link" onClick={() => { setBack(0); setCalendar(false); }}>최근 일</button> <b>{today.getFullYear()}. {today.getMonth() + 1}</b></p>
          <ol>
            {["일", "월", "화", "수", "목", "금", "토"].map((w) => <li key={w} className="is-week">{w}</li>)}
            {Array.from({ length: new Date(today.getFullYear(), today.getMonth(), 1).getDay() }, (_, i) => <li key={`e${i}`} />)}
            {Array.from({ length: new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() }, (_, i) => {
              const d = i + 1, ago = today.getDate() - d;
              return (
                <li key={d}>
                  <button type="button" disabled={ago < 0 || ago > last} aria-pressed={ago === back} onClick={() => { setBack(ago); setCalendar(false); }}>{d}</button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
  const periods = (
    <Segmented className="bl-segment" label="기간" value={period} onChange={setPeriod} options={(Object.keys(PERIOD) as Period[]).map((p) => [p, PERIOD[p]] as const)} />
  );

  return (
    <div className="bl-subpage bl-stats">
      <PageHead title="통계" back={backHref} />
      <Segmented tabs className="bl-tabs-line is-stats" value={tab} onChange={(t) => { setTab(t); setSub(0); }} options={(Object.keys(TABS) as Tab[]).map((t) => [t, TABS[t].label] as const)} />
      {subs.length > 0 && (
        <Segmented tabs className="bl-subtabs" value={String(sub)} onChange={(i) => setSub(Number(i))} options={subs.map((s, i) => [String(i), s] as const)} />
      )}
      {dateNav}

      {tab === "daily" && (
        <section className="bl-stat-today">
          <h2>오늘 조회수 <span className="bl-pill">실시간</span><small>{fmt(day)} 기준</small></h2>
          <p className="bl-big">{DAILY_VIEWS[idx]}</p>
          <h2>오늘 지표<small>{fmt(day)} 기준</small></h2>
          <dl className="bl-stat-grid">
            <div><dt>공감수</dt><dd>{back === 0 ? TODAY_STATS.likes : 0}</dd></div>
            <div><dt>댓글수</dt><dd>{back === 0 ? COMMENTS.filter((c) => myPosts.some((p) => p.id === c.postId)).length : 0}</dd></div>
            <div><dt>이웃증감수</dt><dd>{back === 0 ? TODAY_STATS.neighborChange : 0}</dd></div>
          </dl>
          <LineChart values={series.map((s) => s.v)} labels={series.map((s) => s.l)} picked={picked} label="최근 조회수 그래프" />
        </section>
      )}

      {tab === "visit" && (
        <section>
          {periods}
          <ul className="bl-legend"><li className="is-on">전체</li><li>피이웃</li><li>서로이웃</li><li>기타</li></ul>
          <p className="bl-stat-pick"><small>{fmt(day)} {PERIOD[period]}</small><b>{series[picked].v}</b></p>
          <LineChart values={series.map((s) => s.v)} labels={series.map((s) => s.l)} picked={picked} label={`${subs[sub]} 그래프`} />
          <table className="bl-table">
            <thead><tr><th>{period === "day" ? "날짜" : "기간"}</th><th>전체</th><th>피이웃</th><th>서로이웃</th><th>기타</th></tr></thead>
            <tbody>
              {[...series].reverse().slice(0, 7).map((s) => {
                const f = Math.round(s.v * VISIT_SPLIT.follower), m = Math.round(s.v * VISIT_SPLIT.mutual);
                return <tr key={s.l}><th>{s.l}</th><td>{s.v}</td><td>{f}</td><td>{m}</td><td>{s.v - f - m}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
      )}

      {tab === "user" && (
        <section>
          {periods}
          <ul className="bl-bars">
            {USER_BARS[subs[sub]].map(([k, v]) => <li key={k}><span>{k}</span><i style={{ width: `${v}%` }} /><b>{v}%</b></li>)}
          </ul>
        </section>
      )}

      {tab === "rank" && (
        <section>
          {periods}
          <ol className="bl-rank">
            {[...myPosts.filter((p) => p.visibility === "public")]
              .sort((a, b) => (sub === 0 ? b.reads - a.reads : sub === 1 ? b.likes - a.likes : COMMENTS.filter((c) => c.postId === b.id).length - COMMENTS.filter((c) => c.postId === a.id).length))
              .map((p, i) => <li key={p.id}><i>{i + 1}</i><span>{p.title}</span><b>{sub === 0 ? p.reads : sub === 1 ? p.likes : COMMENTS.filter((c) => c.postId === p.id).length}</b></li>)}
          </ol>
        </section>
      )}
    </div>
  );
}
