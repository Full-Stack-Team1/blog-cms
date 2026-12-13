// ≡ paragraph panel: 4 aligns and lists, applied to the chosen block at once (same values as row 2, laid out for phones). Line spacing left out (Tistory has none).
import { AlignCenter, AlignJustify, AlignLeft, AlignRight } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { LISTS } from "@/utils/post-editor-config";
import { applyTextStyle } from "./apply-style";

const ALIGNS = [
  { value: "left", label: "왼쪽 정렬", Icon: AlignLeft }, { value: "center", label: "가운데 정렬", Icon: AlignCenter },
  { value: "right", label: "오른쪽 정렬", Icon: AlignRight }, { value: "justify", label: "양끝 정렬", Icon: AlignJustify },
];

export function MobileParagraphPanel({ s }: { s: PostEditorState }) {
  const set = (patch: Partial<typeof s.style>) => applyTextStyle(s, patch);
  return (
    <div className="pe-m-panel pe-m-paragraph">
      <div className="pe-m-chip-row" role="group" aria-label="정렬">
        <span>정렬</span>
        {ALIGNS.map(({ value, label, Icon }) => (
          <button key={value} type="button" aria-label={label} aria-pressed={s.style.align === value} className={s.style.align === value ? "is-selected" : ""} onClick={() => set({ align: value })}>
            <Icon size={icon.lg} aria-hidden />
          </button>
        ))}
      </div>
      <div className="pe-m-chip-row" role="group" aria-label="목록">
        <span>목록</span>
        {LISTS.map((v) => (
          <button key={v} type="button" aria-pressed={s.style.list === v} className={s.style.list === v ? "is-selected" : ""} onClick={() => set({ list: v })}>{v}</button>
        ))}
      </div>
    </div>
  );
}
