// Tistory's 오늘의 블로그: one big photo with the title over it, and dots to switch posts.
import { Link } from "react-router-dom";
import { useState } from "react";
import { FEATURED, ME, POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";

/** Is there a 오늘의 블로그 post to show (operator picks, #434; none picked or all gone → the band may go). */
export const hasFeatured = () => FEATURED.some((id) => POSTS.some((x) => x.id === id && x.visibility === "public"));

export function FeaturedBlog() {
  const [i, setI] = useState(0);
  const p = POSTS.find((x) => x.id === FEATURED[i] && x.visibility === "public");
  // useUser must run every render; ME is only a stand-in until the post is found (then nothing is drawn).
  const author = useUser(p?.userId ?? ME);
  if (!p) return null;
  return (
    <section className="bp-featured" aria-label="오늘의 블로그">
      <Link to={blogHref.post(p.id)} className="bp-featured-link" style={{ backgroundImage: `url(${p.photos[0]})` }}>
        <span className="bp-featured-tag">오늘의 블로그</span>
        <span className="bp-featured-title">“{p.title}”</span>
        <span className="bp-featured-author">{author.name}</span>
      </Link>
      <div className="bp-dots" role="tablist" aria-label="오늘의 블로그 넘기기">
        {FEATURED.map((id, n) => <button key={id} type="button" role="tab" aria-selected={n === i} aria-label={`${n + 1}번째`} onClick={() => setI(n)} />)}
      </div>
    </section>
  );
}
