// Grouped buttons in the row 2 toolbar (3 aligns, 3 layouts, code background, quote style, map format, table align).
import { icon } from "@/ui/theme";
import { ALIGN_ICONS, GROUPS, type Align, type Block, type GroupKey } from "@/utils/post-editor-config";
import { ToolbarTip } from "./toolbar-tip";

/** Radio-like buttons that change one field of the selected block (정렬 3개, 배치 3개, 코드 배경 …). */
export function GroupButtons({ group, block, onPick }: { group: GroupKey; block: Block | null; onPick: (patch: Partial<Block>) => void }) {
  const field: keyof Block = group === "align3" || group === "tableAlign" ? "align" : group === "arrange3" ? "arrange" : "variant";
  const current = block ? String(block[field]) : "";
  return (
    <li className={`pe-prop-item pe-prop-group is-${group}`}>
      {GROUPS[group].map((g) => {
        const on = current === g.value || (group === "quoteStyle" && current === "default" && g.value === "default");
        const Icon = field === "align" ? ALIGN_ICONS[g.value as Align] : null;
        return (
          <button key={g.value} type="button" className={`pe-prop-toggle pe-group-${group}-${g.value}${on ? " is-selected" : ""}`} aria-pressed={on} aria-label={g.tip}
            onClick={() => onPick({ [field]: g.value } as Partial<Block>)}>
            {Icon ? <Icon size={icon.lg} aria-hidden /> : <span className="pe-group-art" aria-hidden />}
            <ToolbarTip text={g.tip} />
          </button>
        );
      })}
    </li>
  );
}
