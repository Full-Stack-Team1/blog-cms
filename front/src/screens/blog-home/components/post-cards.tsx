// Card view (photo mine 1·2): time, n reads, photo, title, 3 lines of text (then …), ♡💬 send.
// Wide screens lay it out like the Tistory list: text on the left, a small photo on the right (CSS).
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, type BlogPost } from "@/dummy/blog";
import { relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { PostActions } from "@/components/blog/post-actions";

export function PostCards({ posts, owner }: { posts: BlogPost[]; owner: string }) {
  return (
    <ul className="bl-cards">
      {posts.map((p) => (
        <li key={p.id} className="bl-card">
          <div className="bl-card-meta">
            <time dateTime={p.at}>{relTime(p.at)}</time>
            {p.visibility === "private" && <span className="bl-private"><Lock size={icon.xs} aria-hidden /> 비공개</span>}
            <span className="bl-card-cat">{p.category}</span>
            {owner === ME && <span className="bl-reads">{p.reads} 읽음</span>}
          </div>
          <Link to={blogHref.post(p.id)} className="bl-card-link">
            {p.photos[0] && <img className="bl-card-photo" src={p.photos[0]} alt="" loading="lazy" />}
            <span className="bl-card-text">
              <b className="bl-card-title">{p.title}</b>
              <span className="bl-excerpt is-three">{p.body.join(" ")}</span>
            </span>
          </Link>
          {/* My cards get ⋯ for 수정하기·삭제하기 (more-sheet.tsx, 8-4); others' blog cards stay without it. */}
          <PostActions post={p} more={p.userId === ME} />
        </li>
      ))}
    </ul>
  );
}
