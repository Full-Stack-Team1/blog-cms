// Phone top bar (Naver blog app capture): [취소]  category · 공개 범위 ▾  [등록]. 등록 turns dark once there is content.
// The middle shows what 등록 will use (my categories from the server, the post's visibility); a pick here is kept for the
// publish sheet, as the sheet's own picks are (button_action.md 1-3).
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState, PublishStart } from "@/hooks/use-post-editor";
import { blogHref } from "@/utils/blog-routes";
import { CategoryInput, DIRECT_INPUT } from "./category-input";
import { useEditorCategories } from "./publish-layer";

const VISIBILITY_LABEL: Record<string, string> = { public: "전체", neighbor: "이웃", mutual: "서로이웃", private: "비공개" };

export function MobileTopBar({ s, start, onKeep }: { s: PostEditorState; start: PublishStart; onKeep: (now: PublishStart) => void }) {
  const [open, setOpen] = useState(false);
  const categories = useEditorCategories(start.category);
  const category = start.category ?? categories[0];
  const [typing, setTyping] = useState(false); // 카테고리 직접입력
  const hasContent = !!s.title.trim() || s.blocks.some((b) => b.type !== "text" || b.text.trim());
  return (
    <header className="pe-m-top">
      <Link className="pe-m-cancel" to={blogHref.feed}>취소</Link>
      <div className="pe-m-category">
        <button type="button" aria-expanded={open} aria-label={`카테고리 ${category}, 공개 범위 ${VISIBILITY_LABEL[start.visibility] ?? start.visibility}`} onClick={() => setOpen(!open)}>
          {category} <span className="pe-m-dot" aria-hidden>·</span> {VISIBILITY_LABEL[start.visibility] ?? start.visibility} <ChevronDown size={icon.sm} aria-hidden />
        </button>
        {open && (
          <ul className="pe-menu-list" role="listbox" aria-label="카테고리">
            <li>{typing
              ? <CategoryInput onSaved={(name) => { onKeep({ ...start, category: name }); setTyping(false); setOpen(false); }} />
              : <button type="button" role="option" aria-selected={false} onClick={() => setTyping(true)}>{DIRECT_INPUT}</button>}</li>
            {categories.map((c) => (
              <li key={c}><button type="button" role="option" aria-selected={c === category} onClick={() => { onKeep({ ...start, category: c }); setOpen(false); }}>{c}</button></li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className={`pe-m-submit${hasContent ? " is-ready" : ""}`} onClick={() => s.setPopup("publish")}>등록</button>
    </header>
  );
}
