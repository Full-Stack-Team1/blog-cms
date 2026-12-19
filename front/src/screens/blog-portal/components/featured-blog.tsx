// 오늘의 블로그: 홈 맨 위의 큰 추천 글. 왼쪽은 사진, 오른쪽은 제목·첫 문장·쓴 사람과 [읽어 보기], ‹ 1/5 › 로 넘긴다(팀원 시안 3, 2026-12-19).
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { icon } from "@/ui/theme";
import { FEATURED, ME, POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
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
  if (!p) return null;
  const go = (d: number) => setI((n + d + ids.length) % ids.length);
  return (
    <section className="bp-featured" aria-label="오늘의 블로그">
      <Link to={blogHref.post(p.id)} className="bp-featured-link" style={{ backgroundImage: `url(${p.photos[0]})` }} aria-label={p.title}>
        <span className="bp-featured-tag">오늘의 블로그</span>
      </Link>
      <div className="bp-featured-text">
        <small className="bp-featured-kicker">오늘의 추천 · {p.category}</small>
        <Link to={blogHref.post(p.id)} className="bp-featured-title">{p.title}</Link>
        {p.body[0] && <p className="bp-featured-lead">{p.body[0]}</p>}
        <span className="bp-featured-author">
          <img src={author.avatar} alt="" loading="lazy" />{author.name}
          <span className="bp-featured-likes"><Heart size={icon.sm} aria-hidden />{p.likes}</span>
        </span>
        <div className="bp-featured-foot">
          <Link to={blogHref.post(p.id)} className="bp-featured-read">읽어 보기</Link>
          {ids.length > 1 && (
            <div className="bp-featured-pager">
              <button type="button" aria-label="이전 추천 글" onClick={() => go(-1)}><ChevronLeft size={icon.md} aria-hidden /></button>
              <span>{n + 1} / {ids.length}</span>
              <button type="button" aria-label="다음 추천 글" onClick={() => go(1)}><ChevronRight size={icon.md} aria-hidden /></button>
            </div>
          )}
        </div>
      </div>
      <div className="bp-dots" role="tablist" aria-label="오늘의 블로그 넘기기">
        {ids.map((id, k) => <button key={id} type="button" role="tab" aria-selected={k === n} aria-label={`${k + 1}번째`} onClick={() => setI(k)} />)}
      </div>
    </section>
  );
}

