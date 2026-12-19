// 오늘의 블로그: the home's top pick drawn as one letter (team letter mockup, 2026-12-19).
// Sender, stamp (post photo), postmark (date), title, first line, date boxes and recipient; ‹ 1/n › turns to the next letter.
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { FEATURED, ME, POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { isGuest } from "@/utils/server-data";
import { useUser } from "@/contexts/blog-context";

const shown = () => FEATURED.filter((id) => POSTS.some((x) => x.id === id && x.visibility === "public"));

/** Is there a 오늘의 블로그 post to show (operator picks, #434; none picked or all gone → the band may go). */
export const hasFeatured = () => shown().length > 0;

export function FeaturedBlog() {
  const ids = shown();
  const [i, setI] = useState(0);
  const n = ids.length ? Math.min(i, ids.length - 1) : 0;
  const p = POSTS.find((x) => x.id === ids[n]);
  // useUser must run every render; ME is only a stand-in until the post is found (then nothing is drawn).
  const author = useUser(p?.userId ?? ME);
  const me = useUser(ME);
  if (!p) return null;
  const go = (d: number) => setI((n + d + ids.length) % ids.length);
  const day = p.at.slice(0, 10).replace(/-/g, "");
  return (
    <section className="bp-featured" aria-label="오늘의 블로그">
      <header className="bp-letter-head">
        <h2>새 편지가 {ids.length}통 왔습니다</h2>
        {ids.length > 1 && (
          <div className="bp-featured-pager">
            <button type="button" aria-label="이전 추천 글" onClick={() => go(-1)}><ChevronLeft size={icon.md} aria-hidden /></button>
            <span>{n + 1} / {ids.length}</span>
            <button type="button" aria-label="다음 추천 글" onClick={() => go(1)}><ChevronRight size={icon.md} aria-hidden /></button>
          </div>
        )}
      </header>
      <article className="bp-letter">
        <p className="bp-letter-from"><small>보낸 사람</small><b>{author.name}</b><span>오늘의 추천 · {p.category}</span></p>
        <Link to={blogHref.post(p.id)} className="bp-letter-stamp" aria-label={p.title}>
          {p.photos[0] && <img src={p.photos[0]} alt="" loading="lazy" />}
        </Link>
        <span className="bp-letter-mark" aria-hidden>{Number(day.slice(4, 6))}.{day.slice(6)}</span>
        <Link to={blogHref.post(p.id)} className="bp-letter-title">{p.title}</Link>
        {p.body[0] && <p className="bp-letter-lead">{p.body[0]}</p>}
        <div className="bp-letter-foot">
          <span className="bp-letter-date" aria-label={`${day.slice(0, 4)}년 ${Number(day.slice(4, 6))}월 ${Number(day.slice(6))}일`}>
            {[...day].map((d, k) => <i key={k} aria-hidden>{d}</i>)}
          </span>
          <small className="bp-letter-to">받는 사람 <b>{isGuest() ? "여러분" : me.name}</b></small>
        </div>
      </article>
      <div className="bp-dots" role="tablist" aria-label="오늘의 블로그 넘기기">
        {ids.map((id, k) => <button key={id} type="button" role="tab" aria-selected={k === n} aria-label={`${k + 1}번째`} onClick={() => setI(k)} />)}
      </div>
    </section>
  );
}
