// One post in the home feed (photo post 1·2): author, title, excerpt (2 lines with photos, else 5, then …), photo strip, time, reaction row.
// Posts from blogs that are not my neighbours get "당신을 위한 추천글" and [이웃추가] on top.
import { MY_NEIGHBORS } from "@/dummy/blog";
import { Link } from "react-router-dom";
import type { BlogPost } from "@/dummy/blog";
import { relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { PhotoCarousel } from "./photo-carousel";
import { PostActions } from "@/components/blog/post-actions";

export function FeedCard({ post, recommended }: { post: BlogPost; recommended: boolean }) {
  const { b } = useBlogCtx();
  const author = useUser(post.userId);
  const following = b.follows.has(post.userId) || MY_NEIGHBORS.some((n) => n.userId === post.userId);
  return (
    <article className="bl-feed-card" aria-label={post.title}>
      <header className="bl-author">
        <Link to={blogHref.blog(post.userId)} className="bl-author-link">
          <img className="bl-avatar" src={author.avatar} alt="" loading="lazy" />
          <span className="bl-author-text">
            {recommended && <small>당신을 위한 추천글</small>}
            <b>{author.name}</b>
          </span>
        </Link>
        {recommended && (
          <button type="button" className={`bl-follow${following ? " is-on" : ""}`} aria-pressed={following} onClick={() => b.follow(post.userId)}>
            {following ? "이웃" : "이웃추가"}
          </button>
        )}
      </header>
      <Link to={blogHref.post(post.id)} className="bl-feed-text">
        <h2 className="bl-feed-title">{post.title}</h2>
        <p className={`bl-excerpt${post.photos.length ? " is-short" : ""}`}>{post.body.join(" ")}</p>
      </Link>
      <PhotoCarousel photos={post.photos} title={post.title} />
      <time className="bl-time" dateTime={post.at}>{relTime(post.at)}</time>
      <PostActions post={post} />
    </article>
  );
}
