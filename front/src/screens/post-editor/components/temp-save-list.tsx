// Saved drafts (NAVER-UI 3-25·3-36): 542×601 window, "총N개", one row per draft, [편집] adds delete per row.
// The list comes from the server, so it is empty until connected (button_action.md 1-4).
import { useState } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";

type Draft = { id: string; title: string; savedAt: string };
/** Filled from the drafts API once it is connected. */
const DRAFTS: Draft[] = [];

export function TempSaveList({ s }: { s: PostEditorState }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="pe-temp" role="dialog" aria-modal aria-label="임시저장 글">
      <div className="pe-temp-dim" onClick={() => s.setPopup(null)} />
      <div className="pe-temp-box">
        <div className="pe-temp-head">
          <strong>임시저장 글</strong>
          <span>총<b>{DRAFTS.length}</b>개</span>
          {DRAFTS.length > 0 && <button type="button" className="pe-temp-edit" onClick={() => setEditing(!editing)}>{editing ? "완료" : "편집"}</button>}
        </div>
        {DRAFTS.length ? (
          <ul className="pe-temp-list">
            {DRAFTS.map((d) => (
              <li key={d.id}>
                <button type="button" className="pe-temp-item"><b>{d.title}</b><small>{d.savedAt}</small>{!editing && <span>작성중</span>}</button>
                {editing && <button type="button" className="pe-temp-delete" aria-label={`${d.title} 삭제`}><X size={icon.md} /></button>}
              </li>
            ))}
          </ul>
        ) : <p className="pe-temp-empty">임시저장된 글이 없습니다.</p>}
        <button type="button" className="pe-temp-close" aria-label="팝업닫기" onClick={() => s.setPopup(null)}><X size={icon.xl} /></button>
      </div>
    </div>
  );
}
