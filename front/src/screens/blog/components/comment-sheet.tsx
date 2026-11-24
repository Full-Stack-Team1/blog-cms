// The comment sheet 💬 opens (photo post 3·4): handle, "댓글 n", [글보기], list, input. Wide screens show it as a centred window.
import { Link } from "react-router-dom";
import { useEffect } from "react";
import { commentCount, commentsOf } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { CommentList } from "@/components/blog/comment-list";

export function CommentSheet({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  const close = () => b.setSheet(null);
  useEffect(() => {
    // Esc closes the top window only: the report window or comment ⋮ menu first, then this sheet.
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !b.reporting && !b.commentMenu) b.setSheet(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b]);
  const count = commentCount(commentsOf(postId, b.added));
  return (
    <div className="bl-dim" onClick={close}>
      <section className="bl-sheet is-comments" role="dialog" aria-modal="true" aria-label="댓글" onClick={(e) => e.stopPropagation()}>
        <span className="bl-sheet-handle" aria-hidden />
        <header className="bl-sheet-head">
          <h2>댓글 <em>{count}</em></h2>
          <Link className="bl-outline" to={blogHref.post(postId)} onClick={close}>글보기</Link>
        </header>
        <CommentList postId={postId} />
      </section>
    </div>
  );
}
