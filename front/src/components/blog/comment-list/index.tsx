// The comment list and its input. Phones show it inside the bottom sheet; wide screens put it right under the post.
import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, USERS } from "@/dummy/blog";
import { commentsOf } from "@/utils/blog-view";
import { useBlogCtx } from "@/contexts/blog-context";
import { CommentItem } from "./components/comment-item";
import { addComment, isServerId, useServerData } from "@/utils/server-data";

/** Longest comment the input takes (our choice; the server checks the same number, button_action.md 8-3). */
const COMMENT_MAX = 3000;

export function CommentList({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  useServerData();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const top = useRef<HTMLUListElement>(null);
  const list = commentsOf(postId, b.added);
  // [답글]: the next comment is a reply to that comment (parentId, 8-3). Before, it only typed "@name" and sent a new comment
  // (유저 시나리오 B 댓글 문제 1).
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const reply = (id: string, userId: string) => { setReplyTo({ id, name: USERS[userId]?.name ?? "댓글" }); input.current?.focus(); };
  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    if (!isServerId(postId)) {
      b.addComment(postId, t, ME);
      setText("");
      return;
    }
    // A real post: saved on the server, then the list is read again.
    setBusy(true);
    void addComment(postId, t, replyTo?.id ?? null).then((problem) => {
      setBusy(false);
      if (problem) { b.say(problem); return; }
      setText("");
      setReplyTo(null);
    });
  };
  return (
    <>
      <ul className="bl-comments" ref={top}>
        {list.length === 0 && <li className="bl-empty">첫 댓글을 남겨 보세요.</li>}
        {list.map((c) => (
          <li key={c.id} className="bl-comment-group">
            <ul>
              <CommentItem c={c} onReply={isServerId(c.id) ? () => reply(c.id, c.userId) : undefined} />
              {c.replies.map((r) => <CommentItem key={r.id} c={r} reply />)}
            </ul>
          </li>
        ))}
        {list.length > 0 && (
          <li className="bl-comments-top">
            <button type="button" onClick={() => top.current?.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp size={icon.lg} aria-hidden /> 첫 댓글로 이동</button>
          </li>
        )}
      </ul>
      {replyTo && (
        <p className="bl-comment-replying">
          <span>{replyTo.name}님에게 답글</span>
          <button type="button" className="bl-chip is-faint" onClick={() => setReplyTo(null)}>취소</button>
        </p>
      )}
      <form className="bl-comment-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea ref={input} rows={1} value={text} maxLength={COMMENT_MAX} placeholder="댓글을 입력해주세요." aria-label="댓글 입력" onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim() || busy}>등록</button>
      </form>
    </>
  );
}
