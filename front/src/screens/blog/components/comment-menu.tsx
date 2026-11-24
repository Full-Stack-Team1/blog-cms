// A comment's ⋮ opens this action sheet (same look as the post ⋯). Others' comments: 신고하기. Mine: 삭제하기 (not connected yet).
import { ME } from "@/dummy/blog";
import { reportKey } from "@/utils/blog-report";
import { useBlogCtx } from "@/contexts/blog-context";

export function CommentMenuSheet({ id, postId, userId }: { id: string; postId: string; userId: string }) {
  const { b } = useBlogCtx();
  const close = () => b.setCommentMenu(null);
  const target = { kind: "comment", id, postId } as const;
  const items = userId === ME
    ? [{ label: "삭제하기", danger: true, run: () => b.say("댓글 삭제는 아직 연결되지 않았어요 (button_action.md 8-3)") }]
    : [{
      label: "신고하기", danger: true,
      run: () => (b.reported.has(reportKey(target)) ? b.say("이미 신고한 댓글이에요.") : b.setReporting(target)),
    }];
  return (
    <div className="bl-dim" onClick={close}>
      <div className="bl-action-sheet" role="dialog" aria-modal="true" aria-label="댓글 메뉴" onClick={(e) => e.stopPropagation()}>
        <ul>
          {items.map((it) => <li key={it.label}><button type="button" className={it.danger ? "is-danger" : undefined} onClick={() => { close(); it.run(); }}>{it.label}</button></li>)}
        </ul>
        <button type="button" className="bl-action-cancel" onClick={close}>취소</button>
      </div>
    </div>
  );
}
