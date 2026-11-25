// The comment sheet 💬 opens (photo post 3·4): handle, "댓글 n", [글보기], list, input. Wide screens show it as a centred window.
import { Link } from "react-router-dom";
import { commentCount, commentsOf } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { CommentList } from "@/components/blog/comment-list";
import { useModalLayer } from "@/ui/lib/use-modal-layer";

export function CommentSheet({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  const close = () => b.setSheet(null);
  // Esc closes the top window only: a comment ⋮ menu or 신고 window over this sheet first, then this sheet.
  const ref = useModalLayer<HTMLElement>(close);
  const count = commentCount(commentsOf(postId, b.added));
  return (
    <div className="bl-dim" onClick={close}>
      <section ref={ref} className="bl-sheet is-comments" role="dialog" aria-modal="true" aria-label="댓글" onClick={(e) => e.stopPropagation()}>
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
