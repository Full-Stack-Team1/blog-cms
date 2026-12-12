// The cover on top of a phone blog (photo mine 1): today n · total n, "○○님의 블로그", avatar, n neighbours, share;
// my blog adds [홈편집], categories, comments, neighbours and stats; someone else's adds [이웃추가] and categories.
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ChartLine, List, MessageSquareText, Plus, Settings, Share, Users } from "lucide-react";
import { icon } from "@/ui/theme";
import { DAILY_VIEWS, ME, MY_NEIGHBORS, NEIGHBORS_OF_ME } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

export function BlogCover({ owner }: { owner: string }) {
  const { b } = useBlogCtx();
  const u = useUser(owner);
  const mine = owner === ME;
  const following = b.follows.has(owner) || MY_NEIGHBORS.some((n) => n.userId === owner);
  const today = DAILY_VIEWS[DAILY_VIEWS.length - 1];
  const total = DAILY_VIEWS.reduce((s, n) => s + n, 0);
  // GET /api/blogs/:id neighborCount (#400); the vite dev mode's dummy users have none.
  const neighbors = u.neighborCount ?? (mine ? NEIGHBORS_OF_ME.length : 1);
  const share = async () => {
    const url = `${window.location.origin}${blogHref.blog(owner)}`;
    try { await navigator.clipboard.writeText(url); b.say("블로그 주소를 복사했어요."); } catch { b.say(url); }
  };
  return (
    <section className="bl-cover" aria-label={u.blogTitle} style={u.cover ? ({ "--bl-cover-img": `url("${u.cover}")` } as CSSProperties) : undefined}>
      <p className="bl-cover-count">오늘 {mine ? today : 0} · 전체 {mine ? total : 0}</p>
      <h1 className="bl-cover-title">{u.blogTitle}</h1>
      <div className="bl-cover-profile">
        <img loading="eager" className="bl-avatar is-cover" src={u.avatar} alt="" />
        <span className="bl-cover-name"><b>{u.name}</b><small>{neighbors}명의 이웃</small></span>
        <button type="button" className="bl-icon-button" aria-label="블로그 공유" onClick={share}><Share size={icon.xl} aria-hidden /></button>
      </div>
      <div className="bl-cover-buttons">
        {mine ? (
          <>
            <Link className="bl-cover-main" to={blogHref.edit}><Settings size={icon.lg} aria-hidden /> 홈편집</Link>
            <button type="button" aria-label="카테고리" onClick={() => b.setSheet({ kind: "category" })}><List size={icon.lg} aria-hidden /></button>
            <Link to={blogHref.comments} aria-label="댓글 모음"><MessageSquareText size={icon.lg} aria-hidden /></Link>
            <Link to={blogHref.neighbors} aria-label="이웃목록"><Users size={icon.lg} aria-hidden /></Link>
            <Link to={blogHref.stats} aria-label="통계"><ChartLine size={icon.lg} aria-hidden /></Link>
          </>
        ) : (
          <>
            <button type="button" className="bl-cover-main" aria-pressed={following} onClick={() => b.follow(owner)}>
              {following ? "이웃" : <><Plus size={icon.lg} aria-hidden /> 이웃추가</>}
            </button>
            <button type="button" aria-label="카테고리" onClick={() => b.setSheet({ kind: "category" })}><List size={icon.lg} aria-hidden /></button>
          </>
        )}
      </div>
    </section>
  );
}
