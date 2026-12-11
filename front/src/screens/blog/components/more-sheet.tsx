// The options ⋯ opens at the bottom (photo post 6). Others' posts: hide this recommendation, stop recommending this blog, report (red), cancel.
// My posts: edit, 수정 이력 (#332), delete, cancel (not in the photos; built in the same look).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { POSTS, ME } from "@/dummy/blog";
import { useBlogCtx } from "@/contexts/blog-context";
import { ReportDialog } from "@/components/blog/report-dialog";
import { RevisionsDialog } from "@/components/blog/revisions-dialog";
import { blogHref } from "@/utils/blog-routes";
import { deletePosts, isServerId } from "@/utils/server-data";

export function MoreSheet({ postId }: { postId: string }) {
  const { b } = useBlogCtx();
  const post = POSTS.find((p) => p.id === postId);
  const close = () => b.setSheet(null);
  // 신고하기 swaps the menu for the report dialog (D12; server: POST /api/reports { targetType: "post" }).
  const [report, setReport] = useState(false);
  // 수정 이력 swaps the menu for the history dialog the same way.
  const [history, setHistory] = useState(false);
  const navigate = useNavigate();
  if (!post) return null;
  if (report) return <ReportDialog target="post" targetId={postId} onClose={close} onSent={() => b.hide(postId)} />;
  if (history) return <RevisionsDialog postId={postId} onClose={close} />;
  const mine = post.userId === ME;
  const pick = (fn: () => void, keep = false) => () => { fn(); if (!keep) close(); };
  const items = mine
    ? [
      // 수정하기: the editor opens with this post (GET /api/posts/:id?for=edit, saves with PATCH).
      { label: "수정하기", run: () => (isServerId(post.id) ? navigate(`${blogHref.write}?edit=${post.id}`) : b.say("예시 글은 고칠 수 없어요.")) },
      { label: "수정 이력", keep: isServerId(post.id), run: () => (isServerId(post.id) ? setHistory(true) : b.say("예시 글은 수정 이력이 없어요.")) },
      // 삭제하기: to the trash (DELETE /api/posts), then back to my blog.
      { label: "삭제하기", danger: true, run: () => {
        if (!isServerId(post.id)) { b.say("예시 글은 지울 수 없어요."); return; }
        if (!window.confirm("이 글을 삭제할까요? 휴지통으로 옮겨져요.")) return;
        void deletePosts([post.id]).then((err) => { b.say(err ?? "글을 삭제했어요."); if (!err) navigate(blogHref.blog(ME)); });
      } },
    ]
    : [
      { label: "이 추천 더 보지 않기", run: () => { b.hide(post.id); b.say("이 글을 피드에서 숨겼어요."); } },
      { label: "이 블로그 추천받지 않기", run: () => { b.hide(`blog:${post.userId}`); b.say("이 블로그 글을 피드에서 숨겼어요."); } },
      { label: "신고하기", danger: true, keep: true, run: () => setReport(true) },
    ];
  return (
    <div className="bl-dim" onClick={close}>
      <div className="bl-action-sheet" role="dialog" aria-modal="true" aria-label="글 메뉴" onClick={(e) => e.stopPropagation()}>
        <ul>
          {items.map((it) => <li key={it.label}><button type="button" className={it.danger ? "is-danger" : undefined} onClick={pick(it.run, "keep" in it && it.keep)}>{it.label}</button></li>)}
        </ul>
        <button type="button" className="bl-action-cancel" onClick={close}>취소</button>
      </div>
    </div>
  );
}
