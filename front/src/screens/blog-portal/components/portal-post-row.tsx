// One post row on wide screens (Naver 이웃새글 and the Tistory list): avatar, name, time, title, 3 lines (…), ♡ likes, 💬 comments, share,
// and a small square photo on the right (count if 2+). Posts from non-neighbours get "당신을 위한 추천글" + [이웃추가], like the phone feed.
import { MY_NEIGHBORS } from "@/dummy/blog";
import { Link } from "react-router-dom";
import { Heart, MessageCircle, Share } from "lucide-react";
import { icon } from "@/ui/theme";
import type { BlogPost } from "@/dummy/blog";
import { commentCount, commentsOf, relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { BookmarkButton } from "@/components/blog/bookmark-button";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { shownComments, shownLikes, useServerData } from "@/utils/server-data";

export function PortalPostRow({ post, recommended = false }: { post: BlogPost; recommended?: boolean }) {
  const { b } = useBlogCtx();
  const author = useUser(post.userId);
  useServerData();
  const liked = b.isLiked(post.id);
  const following = b.follows.has(post.userId) || MY_NEIGHBORS.some((n) => n.userId === post.userId);
  const comments = shownComments(post.id, commentCount(commentsOf(post.id, b.added)));
  const share = async () => {
    const url = `${window.location.origin}${blogHref.post(post.id)}`;
    if (post.allowShare === false) { b.say("작성자가 주소 복사를 허용하지 않은 글이에요."); return; }
    try { await navigator.clipboard.writeText(url); b.say("글 주소를 복사했어요."); } catch { b.say(url); }
  };
  return (
    <article className="bp-row" aria-label={post.title}>
      <div className="bp-row-text">
        <Link className="bp-row-author" to={blogHref.blog(post.userId)}>
          <img className="bl-avatar" src={author.avatar} alt="" loading="lazy" />
          <span>{recommended && <small>당신을 위한 추천글</small>}<b>{author.name}</b><small>{relTime(post.at)}</small></span>
        </Link>
        {recommended && (
          <button type="button" className={`bp-follow is-row${following ? " is-on" : ""}`} aria-pressed={following} onClick={() => b.follow(post.userId)}>
            {following ? "이웃" : "이웃추가"}
          </button>
        )}
        <Link to={blogHref.post(post.id)} className="bp-row-body">
          <h3>{post.title}</h3>
          <p className="bl-excerpt is-three">{post.body.join(" ")}</p>
        </Link>
        <div className="bp-row-actions">
          <button type="button" className={liked ? "is-on" : undefined} aria-pressed={liked} aria-label={liked ? "공감 취소" : "공감"} onClick={() => b.toggleLike(post.id)}>
            <Heart size={icon.lg} aria-hidden />
          </button>
          <span className="bp-row-count"><Heart className="bl-heart-mini" size={icon.xs} aria-hidden />{shownLikes(post, liked)}</span>
          {/* Wide screens: open the post scrolled down to its comments (user 2026-11-20), not a sheet. */}
          <Link className="bp-row-comment" to={blogHref.postComments(post.id)} aria-label={`댓글 ${comments}개`}>
            <MessageCircle size={icon.lg} aria-hidden /><span>{comments}</span>
          </Link>
          <button type="button" className="bp-row-share" aria-label="공유" onClick={share}><Share size={icon.lg} aria-hidden /></button>
          <BookmarkButton postId={post.id} className="bp-row-bookmark" size="lg" />
        </div>
      </div>
      {post.photos[0] && (
        <Link to={blogHref.post(post.id)} className="bp-row-thumb" tabIndex={-1} aria-hidden>
          <img src={post.photos[0]} alt="" loading="lazy" />
          {post.photos.length > 1 && <span>{post.photos.length}</span>}
        </Link>
      )}
    </article>
  );
}
