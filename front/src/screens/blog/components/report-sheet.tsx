// The 신고하기 window, opened from a post's ⋯ or a comment's ⋮. Pick one reason, add an optional note (required for 기타), send.
// Phones show it as a bottom sheet; wide screens as a centred window (same look as the comment sheet). Server: button_action.md 8-16.
// Not connected yet: nothing is sent, and the hiding/covering lasts only in this tab, so the window and the notice say so.
import { useState } from "react";
import { POSTS } from "@/dummy/blog";
import { commentsOf } from "@/utils/blog-view";
import { REPORT_DETAIL_MAX, REPORT_REASONS, reportProblem, type ReportReason, type ReportTarget } from "@/utils/blog-report";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useModalLayer } from "@/ui/lib/use-modal-layer";

/** Shown in the window until the server is connected (button_action.md 8-16). */
const PREVIEW = "신고 기능 미리보기예요. 서버에는 전송되지 않으며, 숨김·가림 상태는 현재 탭에서만 유지되고 새로고침하면 사라져요.";
/** What happens to the reported thing: a post leaves my lists, a comment keeps its place with its text covered. */
const EFFECT = { post: "이 글은 내 목록과 검색에서 숨겨요.", comment: "이 댓글은 자리는 두고 글자만 가려요." } as const;
const SENT = {
  post: "아직 연결되지 않았어요 (button_action.md 8-16). 서버에 보내지 않고 현재 탭에서만 이 글을 숨겼어요.",
  comment: "아직 연결되지 않았어요 (button_action.md 8-16). 서버에 보내지 않고 현재 탭에서만 이 댓글 글자를 가렸어요.",
} as const;

/** The comment (or reply) a report points at, if it still exists. */
function findComment(postId: string, id: string, extra: Parameters<typeof commentsOf>[1]) {
  for (const c of commentsOf(postId, extra)) {
    if (c.id === id) return c;
    const r = c.replies.find((x) => x.id === id);
    if (r) return r;
  }
  return undefined;
}

export function ReportSheet({ target }: { target: ReportTarget }) {
  const { b } = useBlogCtx();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const post = POSTS.find((p) => p.id === (target.kind === "post" ? target.id : target.postId));
  const comment = target.kind === "comment" ? findComment(target.postId, target.id, b.added) : undefined;
  const author = useUser((target.kind === "post" ? post?.userId : comment?.userId) ?? "");
  const close = () => b.setReporting(null);
  const ref = useModalLayer<HTMLElement>(close);
  if (!post || (target.kind === "comment" && !comment)) return null;

  const problem = reportProblem(reason, detail);
  const what = target.kind === "post" ? "글" : "댓글";
  const submit = () => {
    if (problem || !reason) return;
    b.report(target, reason, detail);
    close();
    b.say(SENT[target.kind]);
  };
  return (
    <div className="bl-dim" onClick={close}>
      <section ref={ref} className="bl-sheet is-report" role="dialog" aria-modal="true" aria-label={`${what} 신고`} onClick={(e) => e.stopPropagation()}>
        <span className="bl-sheet-handle" aria-hidden />
        <header className="bl-sheet-head">
          <h2>{what} 신고</h2>
        </header>
        <form className="bl-report" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <p className="bl-report-target">
            <b>{author.name}</b>
            <span>{target.kind === "post" ? post.title : comment?.text}</span>
          </p>
          <fieldset>
            <legend>신고 사유</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className={reason === r.value ? "is-on" : undefined}>
                <input type="radio" name="report-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} />
                {r.label}
              </label>
            ))}
          </fieldset>
          <label className="bl-report-detail">
            <span>{reason === "etc" ? "기타 사유 (필수)" : "자세한 내용 (선택)"}</span>
            <textarea rows={3} value={detail} maxLength={REPORT_DETAIL_MAX} placeholder="신고하는 이유를 적어 주세요." onChange={(e) => setDetail(e.target.value)} />
            <small>{detail.length}/{REPORT_DETAIL_MAX}</small>
          </label>
          <p className="bl-report-help">{EFFECT[target.kind]} {PREVIEW}</p>
          <div className="bl-report-buttons">
            <button type="button" className="bl-outline" onClick={close}>취소</button>
            <button type="submit" className="is-danger" disabled={problem !== null} title={problem ?? undefined}>신고하기</button>
          </div>
        </form>
      </section>
    </div>
  );
}
