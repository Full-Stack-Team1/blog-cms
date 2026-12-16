// The grey band on top of the blog home (Naver): "핫토픽 > topic" on the left, photo cards with titles on them, pages 1 2 3 top right.
// Naver's ad slot on the right holds Tistory's "오늘의 블로그" photo slider instead (we make no ads).
// 카드는 4칸이다: 오늘의 블로그가 있으면 핫토픽 3장 + 오늘의 블로그, 없으면 핫토픽 4장이 띠 너비를 모두 쓴다(팀장 2026-12-16).
// `inline`: an operator put the band below another box (#433), so it sits in the left column instead of across the page.
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { HOT_TOPICS, POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { FeaturedBlog, hasFeatured } from "./featured-blog";
import { SkyBodies } from "./sky-bodies";
import { Segmented } from "@/ui/components/segmented";

const post = (id: string) => POSTS.find((p) => p.id === id && p.visibility === "public");

export function PortalHotTopic({ inline = false }: { inline?: boolean }) {
  const band = inline ? "bp-band is-inline" : "bp-band";
  const [page, setPage] = useState(0);
  const hot = HOT_TOPICS[Math.min(page, HOT_TOPICS.length - 1)];
  // No topic has posts yet (GET /api/home/hot-topics answered []): the band keeps only 오늘의 블로그, and with none of that either it goes (#434).
  if (!hot) return hasFeatured() ? <div className={band}><SkyBodies /><FeaturedBlog /></div> : null;
  const featured = hasFeatured();
  const cards = hot.postIds.map(post).filter((p) => !!p).slice(0, featured || inline ? 3 : 4);
  return (
    <div className={band}>
      <SkyBodies />
      <section className={`bp-hot${featured ? "" : " is-full"}${cards.length > 3 ? " is-four" : ""}`} aria-label="핫토픽">
        <header className="bp-hot-head">
          <h2><em>핫토픽</em><ChevronRight size={icon.md} aria-hidden />{hot.topic}</h2>
          <Segmented tabs className="bp-pager-boxes" label="핫토픽 페이지" value={String(page)} onChange={(n) => setPage(Number(n))} options={HOT_TOPICS.map((_, n) => [String(n), n + 1] as const)} />
        </header>
        <ul className="bp-hot-cards">
          {cards.map((p) => (
            <li key={p.id}>
              <Link to={blogHref.post(p.id)} style={{ backgroundImage: `url(${p.photos[0] ?? ""})` }}>
                <span>{p.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <FeaturedBlog />
    </div>
  );
}
