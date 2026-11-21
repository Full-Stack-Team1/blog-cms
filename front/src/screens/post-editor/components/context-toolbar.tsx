// The toolbar floating above the chosen block (NAVER-UI 3-9·3-11·3-13~3-19): 25×25 buttons, dividers, delete always last.
// One align button cycles left → centre → right (its tooltip names the next one).
import { Pencil, Trash2 } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { ALIGN_ICONS, ALIGN_LABEL, ARRANGE_LABEL, GROUPS, type Align, type Arrange, type Block } from "@/utils/post-editor-config";
import { ToolbarTip } from "./toolbar-tip";

const NEXT_ALIGN: Record<Align, Align> = { left: "center", center: "right", right: "left" };
const EDIT: Partial<Record<Block["type"], { tip: string; popup: "photoEditor" | "place" }>> = {
  image: { tip: "사진 편집", popup: "photoEditor" },
  place: { tip: "장소 편집", popup: "place" },
};

export function ContextToolbar({ s, block }: { s: PostEditorState; block: Block }) {
  const set = (patch: Partial<Block>) => s.update(block.id, patch);
  const edit = EDIT[block.type];
  const AlignIcon = ALIGN_ICONS[block.align];
  const cycle = block.type !== "code" && block.type !== "place";
  const arrange = block.type === "image";
  return (
    <ul className="pe-context-toolbar" aria-label="블록 도구" onClick={(e) => e.stopPropagation()}>
      {block.type === "code" && GROUPS.codeStyle.map((g) => (
        <li key={g.value}>
          <button type="button" className={`pe-ctx-button pe-group-codeStyle-${g.value}${block.variant === g.value ? " is-selected" : ""}`} aria-label={g.tip} onClick={() => set({ variant: g.value })}>
            <span className="pe-group-art" aria-hidden /><ToolbarTip text={g.tip} />
          </button>
        </li>
      ))}
      {cycle && (
        <li>
          <button type="button" className="pe-ctx-button" aria-label={ALIGN_LABEL[NEXT_ALIGN[block.align]]} onClick={() => set({ align: NEXT_ALIGN[block.align] })}>
            <AlignIcon size={icon.md} aria-hidden /><ToolbarTip text={ALIGN_LABEL[NEXT_ALIGN[block.align]]} />
          </button>
        </li>
      )}
      {edit && <li className="pe-ctx-sep" aria-hidden />}
      {edit && (
        <li>
          <button type="button" className="pe-ctx-button" aria-label={edit.tip} onClick={() => s.setPopup(edit.popup)}>
            <Pencil size={icon.md} aria-hidden /><ToolbarTip text={edit.tip} />
          </button>
        </li>
      )}
      {block.type === "place" && GROUPS.mapType.map((g) => (
        <li key={g.value}>
          <button type="button" className={`pe-ctx-button${(block.variant || "image") === g.value ? " is-selected" : ""}`} aria-label={g.tip} onClick={() => set({ variant: g.value })}>
            <span className={`pe-group-art pe-group-mapType-${g.value}`} aria-hidden /><ToolbarTip text={g.tip} />
          </button>
        </li>
      ))}
      {arrange && <li className="pe-ctx-sep" aria-hidden />}
      {arrange && (Object.keys(ARRANGE_LABEL) as Arrange[]).map((a) => (
        <li key={a}>
          <button type="button" className={`pe-ctx-button pe-group-arrange3-${a}${block.arrange === a ? " is-selected" : ""}`} aria-label={ARRANGE_LABEL[a]} onClick={() => set({ arrange: a })}>
            <span className="pe-group-art" aria-hidden /><ToolbarTip text={ARRANGE_LABEL[a]} />
          </button>
        </li>
      ))}
      <li className="pe-ctx-sep" aria-hidden />
      <li>
        <button type="button" className="pe-ctx-button" aria-label="삭제" onClick={() => s.remove(block.id)}>
          <Trash2 size={icon.md} aria-hidden /><ToolbarTip text="삭제" />
        </button>
      </li>
    </ul>
  );
}
