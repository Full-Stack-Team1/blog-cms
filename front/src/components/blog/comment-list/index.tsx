// The comment list and its input. Phones show it inside the bottom sheet; wide screens put it right under the post.
import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { commentsOf } from "@/utils/blog-view";
import { useBlogCtx } from "@/contexts/blog-context";
import { CommentItem } from "./components/comment-item";

/** Longest comment the input takes (our choice; the server checks the same number, button_action.md 8-3). */
const COMMENT_MAX = 3000;

export function CommentList({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const top = useRef<HTMLUListElement>(null);
  const list = commentsOf(postId, b.added);
  const reply = (name: string) => { setText(`@${name} `); input.current?.focus(); };
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    b.addComment(postId, t, ME);
    setText("");
  };
  return (
    <>
      <ul className="bl-comments" ref={top}>
        {list.length === 0 && <li className="bl-empty">첫 댓글을 남겨 보세요.</li>}
        {list.map((c) => (
          <li key={c.id} className="bl-comment-group">
            <ul>
              <CommentItem c={c} onReply={reply} />
              {c.replies.map((r) => <CommentItem key={r.id} c={r} reply onReply={reply} />)}
            </ul>
          </li>
        ))}
        {list.length > 0 && (
          <li className="bl-comments-top">
            <button type="button" onClick={() => top.current?.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp size={icon.lg} aria-hidden /> 첫 댓글로 이동</button>
          </li>
        )}
      </ul>
      <form className="bl-comment-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea ref={input} rows={1} value={text} maxLength={COMMENT_MAX} placeholder="댓글을 입력해주세요." aria-label="댓글 입력" onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim()}>등록</button>
      </form>
    </>
  );
}
