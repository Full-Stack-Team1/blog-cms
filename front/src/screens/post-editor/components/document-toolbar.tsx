// Row 1 document toolbar (NAVER-UI section 2): 18 buttons with the icon above the label; quote and divider are split [icon|▾].
import { useRef } from "react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { DIVIDER_STYLES, DOC_ITEMS, QUOTE_STYLES, type DocKey } from "@/utils/post-editor-config";
import { ToolbarTip } from "./toolbar-tip";

const IMAGE_TYPES = "image/jpeg,image/png,image/gif,image/webp,image/heic";

export function DocumentToolbar({ s }: { s: PostEditorState }) {
  const picker = useRef<HTMLInputElement>(null);
  const press = (key: DocKey) => {
    s.setMenu(null);
    if (key === "image") return picker.current?.click();
    s.runTool(key);
  };
  const pickImages = (files: FileList | null) => s.addImages(files);
  return (
    <ul className="pe-doc-toolbar" aria-label="삽입 도구">
      <input ref={picker} type="file" accept={IMAGE_TYPES} multiple hidden onChange={(e) => { pickImages(e.target.files); e.target.value = ""; }} />
      {DOC_ITEMS.map((item, i) => {
        if (item.kind === "line") return <li key={`line${i}`} className="pe-doc-line" aria-hidden><span /></li>;
        const Icon = item.icon;
        if (item.kind === "split") {
          const menu = item.key === "quotation" ? "quoteOptions" : "dividerOptions";
          const open = s.menu === menu;
          const styles = item.key === "quotation" ? QUOTE_STYLES : DIVIDER_STYLES;
          return (
            <li key={item.key} className="pe-doc-item pe-doc-split">
              <div className={`pe-split${open ? " is-open" : ""}`}>
                <button type="button" className="pe-split-icon" onClick={() => press(item.key)}>
                  <Icon size={icon.xl} aria-hidden /><ToolbarTip text={item.tip} />
                </button>
                <button type="button" className="pe-split-arrow" aria-expanded={open} aria-label={item.optionTip} onClick={() => s.toggleMenu(menu)}>
                  <ToolbarTip text={item.optionTip} />
                </button>
                <span className="pe-doc-label">{item.label}</span>
                {open && (
                  <div className={`pe-option-list pe-option-${item.key}`} role="listbox">
                    {styles.map((v, n) => (
                      <button key={v} type="button" role="option" aria-selected={false} className={`pe-option-preview pe-preview-${item.key}-${v}`}
                        onClick={() => s.insert(item.key, v)}>
                        <span className="pe-preview-art" aria-hidden />
                        <ToolbarTip text={`${item.label} ${n + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        }
        return (
          <li key={item.key} className="pe-doc-item">
            <button type="button" className="pe-doc-button" onClick={() => press(item.key)}>
              <span className="pe-doc-icon"><Icon size={icon.xl} aria-hidden /></span>
              <span className="pe-doc-label">{item.label}</span>
              <ToolbarTip text={item.tip} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
