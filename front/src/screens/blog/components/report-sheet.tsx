// The 신고하기 window, opened from a post's ⋯ or a comment's ⋮. Pick one reason, add an optional note (required for 기타), send.
// Phones show it as a bottom sheet; wide screens as a centred window (same look as the comment sheet). Server: button_action.md 8-16.
import { useEffect, useState } from "react";
import { POSTS } from "@/dummy/blog";
import { commentsOf } from "@/utils/blog-view";
import { REPORT_DETAIL_MAX, REPORT_REASONS, reportProblem, type ReportReason, type ReportTarget } from "@/utils/blog-report";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") b.setReporting(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b]);
  if (!post || (target.kind === "comment" && !comment)) return null;

  const problem = reportProblem(reason, detail);
  const what = target.kind === "post" ? "글" : "댓글";
  const submit = () => {
    if (problem || !reason) return;
    b.report(target, reason, detail);
    close();
    b.say(target.kind === "post" ? "신고가 접수되었어요. 이 글은 더 이상 보이지 않아요." : "신고가 접수되었어요. 이 댓글은 가려서 보여 드려요.");
  };
  return (
    <div className="bl-dim" onClick={close}>
      <section className="bl-sheet is-report" role="dialog" aria-modal="true" aria-label={`${what} 신고`} onClick={(e) => e.stopPropagation()}>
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
          <p className="bl-report-help">신고한 내용은 운영 정책에 따라 검토돼요. 사실과 다른 신고는 제재를 받을 수 있어요.</p>
          <div className="bl-report-buttons">
            <button type="button" className="bl-outline" onClick={close}>취소</button>
            <button type="submit" className="is-danger" disabled={problem !== null} title={problem ?? undefined}>신고하기</button>
          </div>
        </form>
      </section>
    </div>
  );
}
