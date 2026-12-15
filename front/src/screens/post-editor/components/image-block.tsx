// 글 속 사진: 고르면 모서리·좌우 테두리를 끌어 크기를 바꾼다(비율 유지). 정한 너비(block.width)대로 글쓰기와 글 화면에 같은 크기로 보인다.
import { useRef, useState, type PointerEvent } from "react";
import { Check } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import type { Block } from "@/utils/post-editor-config";
import { PHOTO_MIN_WIDTH, resizedWidth, type ResizeHandle } from "@/utils/photo-edit";
import { TextEditable } from "./text-editable";

const HANDLES: { key: ResizeHandle; name: string }[] = [
  { key: "nw", name: "왼쪽 위" }, { key: "ne", name: "오른쪽 위" }, { key: "e", name: "오른쪽" },
  { key: "se", name: "오른쪽 아래" }, { key: "sw", name: "왼쪽 아래" }, { key: "w", name: "왼쪽" },
];

export function ImageBlock({ s, block }: { s: PostEditorState; block: Block }) {
  const figure = useRef<HTMLElement>(null);
  const drag = useRef<{ handle: ResizeHandle; pointerId: number; x: number; y: number; w: number; h: number; max: number; now: number } | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const isRep = (s.blocks.some((b) => b.id === s.cover) ? s.cover : s.blocks.find((b) => b.type === "image")?.id) === block.id;
  const inline = block.arrange === "inline";
  const width = inline ? undefined : live ?? block.width;

  const down = (handle: ResizeHandle) => (e: PointerEvent<HTMLButtonElement>) => {
    const img = figure.current?.querySelector("img");
    const r = img?.getBoundingClientRect();
    const column = figure.current?.parentElement?.clientWidth;
    if (!r?.width || !column) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, pointerId: e.pointerId, x: e.clientX, y: e.clientY, w: r.width, h: r.height, max: column, now: r.width };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.now = resizedWidth(d.handle, d.w, d.h, e.clientX - d.x, e.clientY - d.y, PHOTO_MIN_WIDTH, d.max);
    setLive(d.now);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setLive(null);
    // 작게 보기(is-small)로 절반에 묶여 있던 사진도 끌어 정한 너비를 따른다.
    if (d && d.now !== d.w) s.update(block.id, { width: d.now, height: Math.max(1, Math.round(d.now * (d.h / d.w))), ...(block.arrange === "small" ? { arrange: "doc" } : {}) });
  };

  return (
    <figure ref={figure} className={`pe-media pe-image is-${block.arrange}`} style={width ? { width, maxWidth: "100%" } : undefined}>
      <div className="pe-image-box">
        {block.src ? <img loading="lazy" src={block.src} alt={block.sub || "사진"} draggable={false} /> : <div className="pe-media-empty" aria-hidden />}
        {s.selected === block.id && block.src && !inline && HANDLES.map((h) => (
          // draggable + preventDefault: the block itself is draggable (순서 바꾸기), so a handle must not start that drag.
          <button key={h.key} type="button" className={`pe-image-handle is-${h.key}`} aria-label={`${h.name} 사진 크기 조절`} draggable
            onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={(e) => e.stopPropagation()}
            onPointerDown={down(h.key)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        ))}
        {live !== null && <span className="pe-image-size" aria-hidden>{live}px</span>}
      </div>
      <button type="button" className={`pe-rep${isRep ? " is-selected" : ""}`} onClick={(e) => { e.stopPropagation(); s.setCover(block.id); s.say("대표 사진으로 정했어요."); }}>
        {isRep && <Check size={icon.xs} aria-hidden />} 대표
      </button>
      <figcaption><TextEditable className="pe-caption" value={block.caption ?? ""} label="사진 설명" placeholder="사진 설명을 입력하세요." onChange={(caption) => s.update(block.id, { caption })} /></figcaption>
    </figure>
  );
}
