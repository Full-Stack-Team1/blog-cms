// One blog on the 이달의 블로그 page: profile, blog name, intro, up to 3 recent public photos and [이웃추가].
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, MY_NEIGHBORS, POSTS } from "@/dummy/blog";
import { MONTHLY_INFO } from "@/utils/server-data";
import { blogPosts } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

/** Recent photos shown per blog. */
const PHOTOS_MAX = 3;

export function MonthlyBlog({ id }: { id: string }) {
  const { b } = useBlogCtx();
  const u = useUser(id);
  const posts = blogPosts(id, ME);
  // Signed in to the server, the count and photos are what it counted (public posts only); else the stand-in posts.
  const info = MONTHLY_INFO[id];
  const count = info?.postCount ?? posts.length;
  const photos = info
    ? info.photos.slice(0, PHOTOS_MAX).map((p) => ({ src: p.url, postId: p.postId, title: POSTS.find((x) => x.id === p.postId)?.title ?? "글" }))
    : posts.flatMap((p) => p.photos.map((src) => ({ src, postId: p.id, title: p.title }))).slice(0, PHOTOS_MAX);
  const neighbor = MY_NEIGHBORS.some((n) => n.userId === id) || b.follows.has(id);
  return (
    <li className="bm-blog">
      <div className="bm-head">
        <Link to={blogHref.blog(id)} className="bm-who">
          <img className="bl-avatar is-cover" src={u.avatar} alt="" loading="lazy" />
          <span><b>{u.blogTitle}</b><small>{u.name} · 글 {count}개</small></span>
        </Link>
        {/* 내 블로그에는 이웃 버튼이 없다(나를 이웃으로 추가할 수 없음, 유저 시나리오 B6 문제 3). */}
        {id !== ME && (
          <button type="button" className={`bp-follow${neighbor ? " is-on" : ""}`} aria-pressed={neighbor} onClick={() => b.follow(id)}>
            {neighbor ? "이웃" : <><Plus size={icon.sm} aria-hidden /> 이웃추가</>}
          </button>
        )}
      </div>
      <p className="bm-intro">{u.intro}</p>
      {photos.length > 0 && (
        <ul className="bm-photos">
          {photos.map(({ src, postId, title }, i) => (
            <li key={src + i}>
              <Link to={blogHref.post(postId)} aria-label={title}><img src={src} alt="" loading="lazy" /></Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
