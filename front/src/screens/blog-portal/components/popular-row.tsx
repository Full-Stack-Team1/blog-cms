// One line of the 인기글 list (Tistory): rank, author, title and a small photo.
import { Link } from "react-router-dom";
import { POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";

export function PopularRow({ id, rank }: { id: string; rank: number }) {
  const p = POSTS.find((x) => x.id === id)!;
  const u = useUser(p.userId);
  return (
    <li>
      <Link to={blogHref.post(p.id)}>
        <i aria-hidden>{rank}</i>
        <span className="bp-popular-text"><small>{u.name}</small><b>{p.title}</b></span>
        {p.photos[0] && <img src={p.photos[0]} alt="" loading="lazy" />}
      </Link>
    </li>
  );
}
