// Editing area (NAVER-UI 3-3): centred 886 wide (tablet 640, mobile 360), a line under the 32px title, 40 between blocks.
// While a block is dragged the editor turns light grey and the block's old place fades (NAVER-UI 3-35).
// Phones have "위치 추가" (add a place) under the title (Naver blog app capture).
import { useState, type CSSProperties } from "react";
import { MapPin } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { EditorBlock } from "./editor-block";
import { FONT_FAMILY } from "@/utils/post-editor-config";

export function EditorCanvas({ s, phone = false }: { s: PostEditorState; phone?: boolean }) {
  const [dragging, setDragging] = useState<string | null>(null);
  return (
    <main className={`pe-canvas${dragging ? " is-dragging" : ""}`} onClick={() => s.setMenu(null)}>
      <div className="pe-content">
        <div className={`pe-title${s.selected === "title" ? " is-focused" : ""}`}>
          <textarea className="pe-title-input" rows={1} value={s.title} style={{ fontFamily: FONT_FAMILY[s.titleLook.font], textAlign: s.titleLook.align as CSSProperties["textAlign"] }} placeholder="제목" aria-label="제목"
            onFocus={() => s.setSelected("title")} onChange={(e) => s.setTitle(e.target.value.replace(/\n/g, ""))} />
        </div>
        {phone && (
          <button type="button" className="pe-m-place" onClick={() => s.setPopup("place")}>
            <MapPin size={icon.md} aria-hidden /> 위치 추가
          </button>
        )}
        {s.blocks.map((b, i) => (
          <EditorBlock key={b.id} s={s} block={b} first={i === 0} dragging={dragging === b.id}
            onDragStart={() => setDragging(b.id)} onDragEnd={() => setDragging(null)}
            onDropHere={() => { if (dragging) s.move(dragging, b.id); setDragging(null); }} />
        ))}
      </div>
    </main>
  );
}
