// List view: small photo + title (date underneath). A post without a photo shows the title only.
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { icon } from "@/ui/theme";
import type { BlogPost } from "@/dummy/blog";
import { relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";

export function PostRows({ posts }: { posts: BlogPost[] }) {
  return (
    <ul className="bl-rows">
      {posts.map((p) => (
        <li key={p.id}>
          <Link to={blogHref.post(p.id)}>
            {p.photos[0] && <img src={p.photos[0]} alt="" loading="lazy" />}
            <span className="bl-row-text">
              <b>{p.visibility === "private" && <Lock size={icon.sm} aria-label="비공개" />}{p.title}</b>
              <small>{relTime(p.at)}</small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
