// One block: choosing it shows a green outline and the floating toolbar, and it can be dragged.
import { useState } from "react";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { TYPING } from "@/hooks/use-editor-keys";
import type { Block } from "@/utils/post-editor-config";
import { BlockBody } from "./block-body";
import { ContextToolbar } from "./context-toolbar";

/** Blocks the measured editor shows a floating toolbar for. A photo draws its own, over the photo (image-block.tsx). */
const WITH_CONTEXT = new Set(["code", "place", "file", "divider"]);

/** Places inside a block where dragging the mouse means something else. */
const OWN_DRAG = `${TYPING}, .pl-dir`;

export function EditorBlock({ s, block, first, dragging, onDragStart, onDragEnd, onDropHere }: {
  s: PostEditorState; block: Block; first: boolean; dragging: boolean;
  onDragStart: () => void; onDragEnd: () => void; onDropHere: () => void;
}) {
  const selected = s.selected === block.id;
  const isText = block.type === "text";
  // Over a typing place or a live map the block cannot be dragged, or selecting a table cell's text or moving the map
  // would carry the whole block away.
  const [ownDrag, setOwnDrag] = useState(false);
  return (
    <section className={`pe-block is-${block.type} align-${block.align}${selected ? " is-selected" : ""}${dragging ? " is-drag-source" : ""}`}
      data-block={block.id} draggable={!isText && !ownDrag} aria-label={`${block.type} 블록`}
      onPointerOver={(e) => { if (e.buttons === 0) setOwnDrag((e.target as Element).closest(OWN_DRAG) !== null); }}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart(); }} onDragEnd={onDragEnd}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onDropHere(); }}
      onClick={(e) => { e.stopPropagation(); s.setSelected(block.id); s.setMenu(null); }}>
      {isText && selected && (
        <button type="button" className="pe-add-block" aria-label="문단 추가" title="아래에 새 문단 추가" onClick={(e) => {
          // The click must not reach the section below, which would select this block again.
          e.stopPropagation();
          const id = s.insert("text");
          // The new block is drawn after this click: then the caret goes into it.
          setTimeout(() => document.querySelector<HTMLElement>(`[data-block="${id}"] [contenteditable]`)?.focus(), 0);
        }}>
          <Plus size={icon.lg} aria-hidden />
        </button>
      )}
      {selected && WITH_CONTEXT.has(block.type) && <ContextToolbar s={s} block={block} />}
      <BlockBody s={s} block={block} first={first} />
    </section>
  );
}
