// 수정 이력 (#332, 명세 (1)-선택2): ⋯ → 수정 이력 on my published post. The list of earlier versions (newest first, the 50
// newest are kept), one version's title and body, and 이 판으로 되돌리기 — the version now becomes a version too, so a
// restore can be undone the same way. Server: GET/POST /api/posts/:id/revisions… (button_action.md 1-3·8-4).
import { useEffect, useId, useState } from "react";
import { ChevronLeft, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { dotDateTime } from "@/utils/blog-view";
import { loadRevision, loadRevisions, restoreRevision, type RevisionDetail, type RevisionItem } from "@/utils/server-data";
import { RichDocView } from "./rich-doc-view";

export function RevisionsDialog({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { b } = useBlogCtx();
  const titleId = useId();
  const [list, setList] = useState<RevisionItem[] | null | undefined>(undefined);
  const [open, setOpen] = useState<RevisionDetail | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void loadRevisions(postId).then((r) => { if (live) setList(r); });
    return () => { live = false; };
  }, [postId]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  const show = async (item: RevisionItem) => {
    setBusy(true);
    const r = await loadRevision(postId, item.revision);
    setBusy(false);
    if (r) setOpen(r); else b.say("이 판을 불러오지 못했어요.");
  };
  const restore = async () => {
    if (!open || busy) return;
    if (!window.confirm(`${dotDateTime(open.createdAt)} 판으로 되돌릴까요? 지금 내용도 이력에 남아요.`)) return;
    setBusy(true);
    const err = await restoreRevision(postId, open.revision);
    setBusy(false);
    b.say(err ?? "그 판으로 되돌렸어요.");
    if (!err) onClose();
  };
  return (
    <div className="bl-dim" onClick={onClose}>
      <section className="bl-sheet bl-revisions" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="bl-sheet-head">
          {open && <button type="button" className="bl-icon-button" aria-label="목록으로" onClick={() => setOpen(null)}><ChevronLeft size={icon.xl} aria-hidden /></button>}
          <h2 id={titleId}>{open ? dotDateTime(open.createdAt) : "수정 이력"}</h2>
          <button type="button" className="bl-icon-button" aria-label="닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>
        </div>
        {open ? (
          <>
            <article className="bl-revisions-view" aria-label={`${open.title} (고치기 전)`}>
              <h3>{open.title || "제목 없음"}</h3>
              <RichDocView doc={open.doc} title={open.title} className="bl-post-body bl-rich" />
            </article>
            <button type="button" className="bl-revisions-restore" disabled={busy} onClick={() => void restore()}>
              {busy ? "되돌리는 중…" : "이 판으로 되돌리기"}
            </button>
          </>
        ) : list === undefined ? <p className="bl-empty">불러오는 중이에요…</p>
          : list === null ? <p className="bl-empty">수정 이력을 불러오지 못했어요.</p>
            : list.length === 0 ? <p className="bl-empty">아직 고친 적이 없어요. 발행한 글을 고치면 고치기 전 내용이 여기 남아요.</p>
              : (
                <ul className="bl-revisions-list">
                  {list.map((item) => (
                    <li key={item.revision}>
                      <button type="button" disabled={busy} onClick={() => void show(item)}>
                        <b>{item.title || "제목 없음"}</b>
                        <time dateTime={item.createdAt}>{dotDateTime(item.createdAt)}에 고치기 전</time>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
      </section>
    </div>
  );
}
