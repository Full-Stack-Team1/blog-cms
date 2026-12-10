// 블로그관리 홈 (Tistory /manage, measured 2026-11-20): "2026-11-20 기준", the number row with [통계 📊], the 30-day chart,
// 최근 7일 통계 (인기글 1~9 with accent ranks · 유입 채널 bars · 유입 키워드) and 최근 글 (first card is text, the rest photos,
// each with 댓글 n · 공감 n). Numbers come from GET /api/stats/summary once signed in (button_action.md 8-8, 8-13).
import { useStats } from "@/hooks/use-stats";
import { Link } from "react-router-dom";
import { BarChart3 } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENTS, DAILY_VIEWS, DAILY_VISITORS, INFLOW_CHANNELS, INFLOW_KEYWORDS, ME, POSTS, TODAY, TODAY_DATE } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { ManageSummary } from "./manage-summary";
import { ManageLineChart } from "./manage-line-chart";
import { shownComments } from "@/utils/server-data";

/** How many posts the 인기글 list and the 최근 글 row show. */
const POPULAR_LIMIT = 9;
const RECENT_LIMIT = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

export function ManageHome() {
  useStats();
  const today = TODAY_DATE;
  const days = DAILY_VIEWS.map((_, i) => new Date(today.getTime() - (DAILY_VIEWS.length - 1 - i) * DAY_MS));
  const mine = POSTS.filter((p) => p.userId === ME);
  const popular = mine.filter((p) => p.visibility === "public").sort((a, b) => b.reads - a.reads).slice(0, POPULAR_LIMIT);
  const recent = [...mine].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT_LIMIT);
  const comments = (id: string) => shownComments(id, COMMENTS.filter((c) => c.postId === id).reduce((n, c) => n + 1 + c.replies.length, 0));
  return (
    <section className="bm-page">
      <p className="bm-when">{TODAY} 기준</p>
      <ManageSummary right={<Link className="bm-box-button bm-summary-link" to={blogHref.manage("statistics/blog")}>통계 <BarChart3 size={icon.sm} aria-hidden /></Link>} />
      <div className="bm-box bm-chart-box"><ManageLineChart views={DAILY_VIEWS} visitors={DAILY_VISITORS} days={days} /></div>

      <h2 className="bm-title">최근 7일 통계</h2>
      <div className="bm-split">
        <section className="bm-box bm-card" aria-labelledby="bm-popular">
          <h3 id="bm-popular">인기글</h3>
          <ol className="bm-rank">{popular.map((p, i) => <li key={p.id}><i>{i + 1}</i><Link to={blogHref.post(p.id)}>{p.title}</Link></li>)}</ol>
        </section>
        <div className="bm-split-side">
          <section className="bm-box bm-card" aria-labelledby="bm-channel">
            <h3 id="bm-channel">유입 채널</h3>
            <ul className="bm-meter">{INFLOW_CHANNELS.map(([k, v]) => <li key={k}><span>{k}</span><i><b style={{ width: `${v}%` }} /></i><em>{v}%</em></li>)}</ul>
          </section>
          <section className="bm-box bm-card" aria-labelledby="bm-keyword">
            <h3 id="bm-keyword">유입 키워드</h3>
            {INFLOW_KEYWORDS.length === 0 ? <p className="bm-muted">유입된 키워드가 없습니다.</p>
              : <ol className="bm-rank">{INFLOW_KEYWORDS.map(([k, v], i) => <li key={k}><i>{i + 1}</i><span>{k}</span><b>{v}</b></li>)}</ol>}
          </section>
        </div>
      </div>

      <h2 className="bm-title">최근 글</h2>
      <ul className="bm-recent">
        {recent.map((p, i) => (
          <li key={p.id}>
            <Link to={blogHref.post(p.id)} className={i === 0 || !p.photos[0] ? "is-text" : undefined}>
              {i > 0 && p.photos[0] && <img src={p.photos[0]} alt="" loading="lazy" />}
              <b>{p.title}</b>
              {(i === 0 || !p.photos[0]) && <span>{p.body.join(" ")}</span>}
              <small>댓글 {comments(p.id)} · 공감 {p.likes}{p.visibility === "private" ? " · 비공개" : ""}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
