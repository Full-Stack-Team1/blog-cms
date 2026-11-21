// One comment (photo post 3·4): avatar, name, ⋮, text, date and time, [답글], [♡ n]. Replies are indented on a grey background.
import { useState } from "react";
import { EllipsisVertical, Heart } from "lucide-react";
import { icon } from "@/ui/theme";
import type { BlogComment } from "@/dummy/blog";
import { dotDateTime } from "@/utils/blog-view";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

export function CommentItem({ c, reply = false, onReply }: { c: BlogComment; reply?: boolean; onReply: (name: string) => void }) {
  const { b } = useBlogCtx();
  const u = useUser(c.userId);
  const [liked, setLiked] = useState(false);
  return (
    <li className={`bl-comment${reply ? " is-reply" : ""}`}>
      <img className="bl-avatar is-comment" src={u.avatar} alt="" />
      <div className="bl-comment-body">
        <div className="bl-comment-head">
          <b>{u.name}</b>
          <button type="button" className="bl-icon-button" aria-label={`${u.name} 댓글 메뉴`} onClick={() => b.say("댓글 메뉴(수정·삭제·신고)는 아직 연결되지 않았어요 (button_action.md 8-3)")}>
            <EllipsisVertical size={icon.lg} aria-hidden />
          </button>
        </div>
        <p className="bl-comment-text">{c.text}</p>
        <time className="bl-comment-time" dateTime={c.at}>{dotDateTime(c.at)}</time>
        <div className="bl-comment-actions">
          <button type="button" className="bl-chip is-faint" onClick={() => onReply(u.name)}>답글</button>
          <button type="button" className={`bl-chip${liked ? " is-on" : ""}`} aria-pressed={liked} aria-label={`공감 ${c.likes + (liked ? 1 : 0)}`} onClick={() => setLiked(!liked)}>
            <Heart size={icon.md} aria-hidden fill={liked ? "currentColor" : "none"} /> {c.likes + (liked ? 1 : 0)}
          </button>
        </div>
      </div>
    </li>
  );
}
