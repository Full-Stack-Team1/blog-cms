// 신고하기 (docs/dm-chat-design.md R12·D12): one dialog for 글 · 대화방 (and 댓글 once comments reach the server).
// Pick one reason; 기타 needs words. The person reported is not told. Server: POST /api/reports (button_action.md 10절).
import { useEffect, useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { sendReport } from "@/utils/server-data";
import {
  REPORT_DETAIL_MAX, REPORT_DETAIL_MIN, REPORT_REASONS, REPORT_TARGET_LABELS, reportReady, type ReportReason, type ReportTarget,
} from "@/utils/report-reasons";

/** `onSent` runs once the report went through (a reported post then leaves the reporter's feeds). */
export function ReportDialog({ target, targetId, onClose, onSent }: { target: ReportTarget; targetId?: string; onClose: () => void; onSent?: () => void }) {
  const { b } = useBlogCtx();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const titleId = useId();
  const ready = reportReady(reason, detail);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || !reason) return;
    // POST /api/reports; the stand-in screens (vite dev) only say it.
    if (usesLocalAuth() || !targetId) { b.say("신고를 받았어요. 운영자가 확인할게요."); onSent?.(); onClose(); return; }
    void sendReport(target, targetId, reason, reason === "other" ? detail.trim() : undefined).then((err) => {
      b.say(err ?? "신고를 받았어요. 운영자가 확인할게요.");
      if (!err) onSent?.();
      onClose();
    });
  };
  return (
    <div className="bl-dim" onClick={onClose}>
      <form className="bl-sheet bl-report" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="bl-sheet-head">
          <h2 id={titleId}>{REPORT_TARGET_LABELS[target]} 신고</h2>
          <button type="button" className="bl-icon-button" aria-label="닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>
        </div>
        <fieldset className="bl-report-reasons">
          <legend>신고 사유를 골라 주세요</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.id}>
              <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} />
              <span>{r.label}</span>
            </label>
          ))}
        </fieldset>
        {reason === "other" && (
          <textarea
            className="bl-report-detail" value={detail} maxLength={REPORT_DETAIL_MAX} rows={3} aria-label="신고 사유 설명"
            placeholder={`어떤 점이 문제인지 ${REPORT_DETAIL_MIN}자 이상 써 주세요.`} onChange={(e) => setDetail(e.target.value)}
          />
        )}
        <p className="bl-report-note">신고해도 상대에게 알리지 않아요.</p>
        <button type="submit" className="bl-report-submit" disabled={!ready}>신고하기</button>
      </form>
    </div>
  );
}
