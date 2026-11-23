// Phone top bar (Naver blog app capture): [취소]  board · 전체 ▾  [등록]. 등록 turns dark once there is content.
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { blogHref } from "@/utils/blog-routes";
import { EDITOR_CATEGORIES } from "@/dummy/post-editor";

/** Categories until the team connects GET /api/categories (button_action.md 1-3). */

export function MobileTopBar({ s }: { s: PostEditorState }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>(EDITOR_CATEGORIES[0]);
  const hasContent = !!s.title.trim() || s.blocks.some((b) => b.type !== "text" || b.text.trim());
  return (
    <header className="pe-m-top">
      <Link className="pe-m-cancel" to={blogHref.feed}>취소</Link>
      <div className="pe-m-category">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {category} <span className="pe-m-dot" aria-hidden>·</span> 전체 <ChevronDown size={icon.sm} aria-hidden />
        </button>
        {open && (
          <ul className="pe-menu-list" role="listbox">
            {EDITOR_CATEGORIES.map((c) => (
              <li key={c}><button type="button" role="option" aria-selected={c === category} onClick={() => { setCategory(c); setOpen(false); }}>{c}</button></li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className={`pe-m-submit${hasContent ? " is-ready" : ""}`} onClick={() => s.setPopup("publish")}>등록</button>
    </header>
  );
}
