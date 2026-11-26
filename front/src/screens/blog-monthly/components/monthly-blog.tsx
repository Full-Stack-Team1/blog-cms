// One blog on the 이달의 블로그 page: profile, blog name, intro, up to 3 recent public photos and [이웃추가].
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, MY_NEIGHBORS } from "@/dummy/blog";
import { blogPosts, notReported } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

/** Recent photos shown per blog. */
const PHOTOS_MAX = 3;

export function MonthlyBlog({ id }: { id: string }) {
  const { b } = useBlogCtx();
  const u = useUser(id);
  const posts = blogPosts(id, ME).filter(notReported(b.reported));
  const photos = posts.flatMap((p) => p.photos.map((src) => ({ src, post: p }))).slice(0, PHOTOS_MAX);
  const neighbor = MY_NEIGHBORS.some((n) => n.userId === id) || b.follows.has(id);
  return (
    <li className="bm-blog">
      <div className="bm-head">
        <Link to={blogHref.blog(id)} className="bm-who">
          <img className="bl-avatar is-cover" src={u.avatar} alt="" />
          <span><b>{u.blogTitle}</b><small>{u.name} · 글 {posts.length}개</small></span>
        </Link>
        <button type="button" className={`bp-follow${neighbor ? " is-on" : ""}`} aria-pressed={neighbor} onClick={() => b.follow(id)}>
          {neighbor ? "이웃" : <><Plus size={icon.sm} aria-hidden /> 이웃추가</>}
        </button>
      </div>
      <p className="bm-intro">{u.intro}</p>
      {photos.length > 0 && (
        <ul className="bm-photos">
          {photos.map(({ src, post }, i) => (
            <li key={src + i}>
              <Link to={blogHref.post(post.id)} aria-label={post.title}><img src={src} alt="" loading="lazy" /></Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
