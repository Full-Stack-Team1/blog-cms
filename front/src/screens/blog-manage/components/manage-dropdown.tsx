// "변경 ⌄", "보기 ⌄", "정렬 ⌄" in Tistory 관리 lists: a text button with a chevron; the layer has titled groups
// ("상태 변경", "카테고리별 보기") and the current choice in the accent colour. Disabled until something is checked (변경).
import { useCallback, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { icon } from "@/ui/theme";
import { useOutsideClose } from "@/hooks/use-outside-close";

export type DropItem = { label: string; on?: boolean; onClick: () => void };
export type DropGroup = { title?: string; items: DropItem[] };

export function ManageDropdown({ label, groups, disabled, align = "left" }: { label: string; groups: DropGroup[]; disabled?: boolean; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutsideClose<HTMLDivElement>(open, close);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div ref={ref} className={`bm-drop is-${align}`}>
      <button type="button" className="bm-drop-button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label} <Chevron size={icon.sm} aria-hidden />
      </button>
      {open && (
        <div className="bm-drop-layer" role="menu" aria-label={label}>
          {groups.map((g, i) => (
            <div key={g.title ?? i} className="bm-drop-group">
              {g.title && <p>{g.title}</p>}
              {g.items.map((it) => (
                <button key={it.label} type="button" role="menuitem" className={it.on ? "is-on" : undefined} aria-current={it.on || undefined} onClick={() => { it.onClick(); close(); }}>{it.label}</button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
