// The options ⋯ opens at the bottom (photo post 6). Others' posts: hide this recommendation, stop recommending this blog, report (red), cancel.
// My posts: edit, delete, cancel (not in the photos; built in the same look).
import { POSTS, ME } from "@/dummy/blog";
import { useBlogCtx } from "@/contexts/blog-context";
import { useModalLayer } from "@/ui/lib/use-modal-layer";

export function MoreSheet({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  const post = POSTS.find((p) => p.id === postId);
  const close = () => b.setSheet(null);
  // Focus goes back to the ⋯ that opened it, so the 신고 window opened from here can return there too.
  const ref = useModalLayer<HTMLDivElement>(close);
  if (!post) return null;
  const mine = post.userId === ME;
  const pick = (fn: () => void) => () => { fn(); close(); };
  const items = mine
    ? [
      { label: "수정하기", run: () => b.say("수정은 글쓰기 화면을 서버와 연결한 뒤 열려요 (button_action.md 8-4)") },
      { label: "삭제하기", danger: true, run: () => b.say("삭제는 아직 연결되지 않았어요 (button_action.md 8-4)") },
    ]
    : [
      { label: "이 추천 더 보지 않기", run: () => { b.hide(post.id); b.say("이 글을 피드에서 숨겼어요."); } },
      { label: "이 블로그 추천받지 않기", run: () => { b.hide(`blog:${post.userId}`); b.say("이 블로그 글을 피드에서 숨겼어요."); } },
      { label: "신고하기", danger: true, run: () => (b.reported.has(`post:${post.id}`) ? b.say("이미 신고한 글이에요.") : b.setReporting({ kind: "post", id: post.id })) },
    ];
  return (
    <div className="bl-dim" onClick={close}>
      <div ref={ref} className="bl-action-sheet" role="dialog" aria-modal="true" aria-label="글 메뉴" onClick={(e) => e.stopPropagation()}>
        <ul>
          {items.map((it) => <li key={it.label}><button type="button" className={it.danger ? "is-danger" : undefined} onClick={pick(it.run)}>{it.label}</button></li>)}
        </ul>
        <button type="button" className="bl-action-cancel" onClick={close}>취소</button>
      </div>
    </div>
  );
}
