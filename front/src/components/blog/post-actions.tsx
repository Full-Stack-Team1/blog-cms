// The ♡ 공감 · 💬 댓글 · 공유 · 메시지 보내기 · ⋯ row (photo post 1). Counts of 0 are hidden (photo mine 2).
// 공유 became the Share2 icon and the 종이비행기 now opens a 1:1 conversation with the author, the post card waiting to go
// (docs/dm-chat-design.md R2, R3, D2). It is hidden on my own posts (D3).
import { useNavigate } from "react-router-dom";
import { Ellipsis, Heart, MessageCircleMore, Send, Share2 } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, type BlogPost } from "@/dummy/blog";
import { commentCount, commentsOf } from "@/utils/blog-view";
import { blogHref, COMMENTS_ID } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { useChatCtx } from "@/contexts/chat-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { isServerId, shownComments, shownLikes, useServerData } from "@/utils/server-data";
import { BookmarkButton } from "./bookmark-button";

export function PostActions({ post, more = true }: { post: BlogPost; more?: boolean }) {
  const { b, phone } = useBlogCtx();
  const navigate = useNavigate();
  const chat = useChatCtx();
  // Phone: the comment sheet (사진 post 3). Wide screens: the post page scrolled down to its comments (user 2026-11-20).
  const openComments = () => {
    if (phone) return b.setSheet({ kind: "comments", postId: post.id });
    const area = document.getElementById(COMMENTS_ID);
    if (area) area.scrollIntoView({ behavior: "smooth", block: "start" });
    else navigate(blogHref.postComments(post.id));
  };
  useServerData();
  const liked = b.isLiked(post.id);
  const likes = shownLikes(post, liked);
  const comments = shownComments(post.id, commentCount(commentsOf(post.id, b.added)));
  const share = async () => {
    const url = `${window.location.origin}${blogHref.post(post.id)}`;
    // 발행 설정의 공유 허용 (A22): 외부 공유를 끈 글은 기기 공유 창을, 블로그/카페 공유를 끈 글은 주소 복사를 막는다.
    const external = post.allowExternal !== false;
    const link = post.allowShare !== false;
    if (!external && !link) { b.say("작성자가 공유를 허용하지 않은 글이에요."); return; }
    if (external && navigator.share) {
      try { await navigator.share({ title: post.title, url }); } catch { /* closed by the user */ }
      return;
    }
    if (!link) { b.say("작성자가 주소 복사를 허용하지 않은 글이에요."); return; }
    try { await navigator.clipboard.writeText(url); b.say("글 주소를 복사했어요."); } catch { b.say(url); }
  };
  // Phones open the room on the 메시지 screen; wide screens open it in the box over this page.
  const message = () => {
    chat.openWithPost(post);
    if (phone) navigate(blogHref.messages);
  };
  return (
    <div className="bl-actions">
      <button type="button" className={`bl-action is-like${liked ? " is-on" : ""}`} aria-pressed={liked} aria-label={liked ? "공감 취소" : "공감"} onClick={() => b.toggleLike(post.id)}>
        <Heart size={icon.xl} aria-hidden />
      </button>
      {likes > 0 && <span className="bl-action-count"><Heart className="bl-heart-mini" size={icon.sm} aria-hidden />{likes}</span>}
      <button type="button" className="bl-action" aria-label={comments > 0 ? `댓글 ${comments}` : "댓글"} onClick={openComments}>
        <MessageCircleMore size={icon.xl} aria-hidden />{comments > 0 && <span>{comments}</span>}
      </button>
      <button type="button" className="bl-action" aria-label="공유하기" onClick={share}>
        <Share2 size={icon.xl} aria-hidden />{post.shares > 0 && <span>{post.shares}</span>}
      </button>
      {post.userId !== ME && (usesLocalAuth() || isServerId(post.userId)) && (
        <button type="button" className="bl-action" aria-label="메시지 보내기" onClick={message}>
          <Send size={icon.xl} aria-hidden />
        </button>
      )}
      <BookmarkButton postId={post.id} className="bl-action" />
      {more && (
        <button type="button" className="bl-action is-more" aria-label="더보기" onClick={() => b.setSheet({ kind: "more", postId: post.id })}>
          <Ellipsis size={icon.xl} aria-hidden />
        </button>
      )}
    </div>
  );
}
