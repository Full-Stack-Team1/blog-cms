// 지운 글 보기 (팀장 2026-12-15): 글 휴지통에서 제목을 누르면 본문과 사진을 읽고, 그 자리에서 [복구]로 되살린다.
// Server: GET /api/manage/trash/:id, POST /api/manage/trash/restore { ids }.
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { dashDateTime } from "@/utils/blog-view";
import { loadTrashPost, restorePosts, type PostTrashDetail, type PostTrashRow } from "@/utils/server-data";

export function TrashPostDialog({ row, onClose, onRestored }: { row: PostTrashRow; onClose: () => void; onRestored: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [post, setPost] = useState<PostTrashDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void loadTrashPost(row.id).then((r) => {
      if (!live) return;
      if (typeof r === "string") setError(r); else setPost(r);
    });
    return () => { live = false; };
  }, [row.id]);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => back?.focus();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  const restore = async () => {
    if (busy) return;
    setBusy(true);
    const err = await restorePosts([row.id]);
    setBusy(false);
    if (err) setError(err); else onRestored();
  };
  return (
    <div className="bl-dim" onClick={onClose}>
      <section className="bl-sheet bl-revisions" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="bl-sheet-head">
          <h2 id={titleId}>지운 글 보기</h2>
          <button ref={closeRef} type="button" className="bl-icon-button" aria-label="닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>
        </div>
        {error && <p className="bl-empty" role="alert">{error}</p>}
        {post ? (
          <>
            <article className="bl-revisions-view" aria-label={`${post.title} (지운 글)`}>
              <h3>{post.title || "제목 없음"}</h3>
              <p className="bm-trash-when">지운 때 {dashDateTime(post.deletedAt)} · 완전 삭제 {dashDateTime(post.purgeAt)}</p>
              <RichDocView doc={post.doc} title={post.title} className="bl-post-body bl-rich" />
            </article>
            <button type="button" className="bl-revisions-restore" disabled={busy} onClick={() => void restore()}>{busy ? "복구하는 중…" : "복구"}</button>
          </>
        ) : !error && <p className="bl-empty">불러오는 중이에요…</p>}
      </section>
    </div>
  );
}
