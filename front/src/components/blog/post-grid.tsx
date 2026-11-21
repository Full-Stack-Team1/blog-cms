// Grid view: photos only, 3 per row. A post without a photo shows its title in the cell.
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { icon } from "@/ui/theme";
import type { BlogPost } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";

export function PostGrid({ posts }: { posts: BlogPost[] }) {
  return (
    <ul className="bl-grid">
      {posts.map((p) => (
        <li key={p.id}>
          <Link to={blogHref.post(p.id)} aria-label={p.title}>
            {p.photos[0] ? <img src={p.photos[0]} alt="" loading="lazy" /> : <span className="bl-grid-text">{p.title}</span>}
            {p.visibility === "private" && <Lock className="bl-grid-lock" size={icon.sm} aria-label="비공개" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
