// 소개 · 인기글 above a blog's 전체글 (8-5·8-6, #410): the owner's 소개 글 and public 전화번호 (GET /api/blogs/:id phone,
// only given when the owner made it public and shows 소개), then the most-liked posts this reader can see.
// A section the owner hid in 홈편집 (sections visible: false) is not drawn.
import { Link } from "react-router-dom";
import { Phone } from "lucide-react";
import { icon } from "@/ui/theme";
import { blogPosts } from "@/utils/blog-view";
import { ME } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";

/** How many posts 인기글 lists (the same as 홈편집). */
const POPULAR_MAX = 5;

export function BlogSections({ owner }: { owner: string }) {
  const u = useUser(owner);
  const show = u.sections ?? { intro: true, popular: true };
  const popular = show.popular
    ? blogPosts(owner, ME).filter((p) => p.likes > 0).sort((a, c) => c.likes - a.likes).slice(0, POPULAR_MAX)
    : [];
  // 대표글 (홈편집 → featuredPostIds): the ones this reader can see, in the owner's order, shown with 인기글.
  const readable = show.popular ? blogPosts(owner, ME) : [];
  const featured = (u.featured ?? []).map((id) => readable.find((p) => p.id === id)).filter((p) => p !== undefined);
  const intro = show.intro && (u.intro || u.phone);
  if (!intro && popular.length === 0 && featured.length === 0) return null;
  return (
    <div className="bl-sections">
      {intro && (
        <section className="bl-section-intro" aria-label="소개">
          {u.intro && <p>{u.intro}</p>}
          {u.phone && <a href={`tel:${u.phone}`}><Phone size={icon.md} aria-hidden /> {u.phone}</a>}
        </section>
      )}
      {featured.length > 0 && (
        <section className="bl-section-popular is-featured" aria-label="대표글">
          <h2>대표글</h2>
          <ul>{featured.map((p) => <li key={p.id}><Link to={blogHref.post(p.id)}>{p.title}</Link></li>)}</ul>
        </section>
      )}
      {popular.length > 0 && (
        <section className="bl-section-popular" aria-label="인기글">
          <h2>인기글</h2>
          <ol>{popular.map((p) => <li key={p.id}><Link to={blogHref.post(p.id)}>{p.title}</Link><small>♡ {p.likes}</small></li>)}</ol>
        </section>
      )}
    </div>
  );
}
