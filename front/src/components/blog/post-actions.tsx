// The ♡ 공감 · 💬 댓글 · 보내기 · ⋯ row (photo post 1). Counts of 0 are hidden (photo mine 2).
import { useNavigate } from "react-router-dom";
import { Ellipsis, Heart, MessageCircleMore, Send } from "lucide-react";
import { icon } from "@/ui/theme";
import type { BlogPost } from "@/dummy/blog";
import { commentCount, commentsOf } from "@/utils/blog-view";
import { blogHref, COMMENTS_ID } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { BookmarkButton } from "./bookmark-button";

export function PostActions({ post, more = true }: { post: BlogPost; more?: boolean }) {
  const { b, phone } = useBlogCtx();
  const navigate = useNavigate();
  // Phone: the comment sheet (사진 post 3). Wide screens: the post page scrolled down to its comments (user 2026-11-20).
  const openComments = () => {
    if (phone) return b.setSheet({ kind: "comments", postId: post.id });
    const area = document.getElementById(COMMENTS_ID);
    if (area) area.scrollIntoView({ behavior: "smooth", block: "start" });
    else navigate(blogHref.postComments(post.id));
  };
  const liked = b.liked.has(post.id);
  const likes = post.likes + (liked ? 1 : 0);
  const comments = commentCount(commentsOf(post.id, b.added));
  const share = async () => {
    const url = `${window.location.origin}${blogHref.post(post.id)}`;
    if (navigator.share) {
      try { await navigator.share({ title: post.title, url }); } catch { /* closed by the user */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); b.say("글 주소를 복사했어요."); } catch { b.say(url); }
  };
  return (
    <div className="bl-actions">
      <button type="button" className={`bl-action is-like${liked ? " is-on" : ""}`} aria-pressed={liked} aria-label={liked ? "공감 취소" : "공감"} onClick={() => b.toggleLike(post.id)}>
        <Heart size={icon.xl} aria-hidden />
      </button>
      {likes > 0 && <span className="bl-action-count"><Heart className="bl-heart-mini" size={icon.sm} aria-hidden />{likes}</span>}
      <button type="button" className="bl-action" aria-label={`댓글 ${comments}개`} onClick={openComments}>
        <MessageCircleMore size={icon.xl} aria-hidden />{comments > 0 && <span>{comments}</span>}
      </button>
      <button type="button" className="bl-action" aria-label="보내기" onClick={share}>
        <Send size={icon.xl} aria-hidden />{post.shares > 0 && <span>{post.shares}</span>}
      </button>
      <BookmarkButton postId={post.id} className="bl-action" />
      {more && (
        <button type="button" className="bl-action is-more" aria-label="더보기" onClick={() => b.setSheet({ kind: "more", postId: post.id })}>
          <Ellipsis size={icon.xl} aria-hidden />
        </button>
      )}
    </div>
  );
}
