// Saved drafts: 542×601 window, "총N개", one row per draft, [편집] adds delete per row.
// The list is GET /api/posts/drafts (newest save first); a row opens that draft, [편집] → × deletes it (button_action.md 1-4).
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { usesLocalAuth } from "@/utils/local-auth";
import { deleteDraft, loadDrafts, useDrafts } from "@/utils/drafts";

const savedLabel = (at: string) => new Date(at).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export function TempSaveList({ s }: { s: PostEditorState }) {
  const [editing, setEditing] = useState(false);
  const { list } = useDrafts();
  useEffect(() => { if (!usesLocalAuth()) void loadDrafts(); }, []);
  const remove = (id: string) => void deleteDraft(id).then((err) => { if (err) s.say(err); });
  return (
    <div className="pe-temp" role="dialog" aria-modal aria-label="임시저장 글">
      <div className="pe-temp-dim" onClick={() => s.setPopup(null)} />
      <div className="pe-temp-box">
        <div className="pe-temp-head">
          <strong>임시저장 글</strong>
          <span>총<b>{list.length}</b>개</span>
          {list.length > 0 && <button type="button" className="pe-temp-edit" onClick={() => setEditing(!editing)}>{editing ? "완료" : "편집"}</button>}
        </div>
        {list.length ? (
          <ul className="pe-temp-list">
            {list.map((d) => (
              <li key={d.id}>
                <button type="button" className="pe-temp-item" onClick={() => { if (!editing) s.openDraft(d.id); }}><b>{d.title || "제목 없음"}</b><small>{savedLabel(d.savedAt)}</small>{!editing && <span>작성중</span>}</button>
                {editing && <button type="button" className="pe-temp-delete" aria-label={`${d.title} 삭제`} onClick={() => remove(d.id)}><X size={icon.md} /></button>}
              </li>
            ))}
          </ul>
        ) : <p className="pe-temp-empty">임시저장된 글이 없습니다.</p>}
        <button type="button" className="pe-temp-close" aria-label="팝업닫기" onClick={() => s.setPopup(null)}><X size={icon.xl} /></button>
      </div>
    </div>
  );
}
