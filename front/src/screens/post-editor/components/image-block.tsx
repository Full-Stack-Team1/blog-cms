// 글 속 사진: 고르면 모서리·좌우 테두리를 끌어 크기를 바꾼다(비율 유지). 정한 너비(block.width)대로 글쓰기와 글 화면에 같은 크기로 보인다.
// 너비를 정하지 않은 사진은 발행한 글처럼 사진의 원래 크기로 보인다(칸보다 크면 칸 너비).
import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import type { Block } from "@/utils/post-editor-config";
import { ContextToolbar } from "./context-toolbar";
import { ResizeDots, type ResizeStart } from "./resize-dots";
import { TextEditable } from "./text-editable";

export function ImageBlock({ s, block }: { s: PostEditorState; block: Block }) {
  const figure = useRef<HTMLElement>(null);
  const [live, setLive] = useState<number | null>(null);
  const isRep = (s.blocks.some((b) => b.id === s.cover) ? s.cover : s.blocks.find((b) => b.type === "image")?.id) === block.id;
  const inline = block.arrange === "inline";
  const width = inline ? undefined : live ?? block.width;

  const start = (): ResizeStart | null => {
    const r = figure.current?.querySelector("img")?.getBoundingClientRect();
    const column = figure.current?.parentElement?.clientWidth;
    return r?.width && column ? { w: r.width, h: r.height, max: column } : null;
  };

  return (
    <figure ref={figure} className={`pe-media pe-image is-${block.arrange}${width || inline || !block.src ? "" : " is-natural"}`} style={width ? { width, maxWidth: "100%" } : undefined}>
      {/* Here, not on the block: the block is as wide as the post, the photo may be smaller. */}
      {s.selected === block.id && <ContextToolbar s={s} block={block} />}
      <div className="pe-image-box">
        {block.src ? <img loading="lazy" src={block.src} alt={block.sub || "사진"} draggable={false} /> : <div className="pe-media-empty" aria-hidden />}
        {s.selected === block.id && block.src && !inline && (
          // 작게 보기(is-small)로 절반에 묶여 있던 사진도 끌어 정한 너비를 따른다.
          <ResizeDots start={start} onLive={setLive} onDone={(w, h) => s.update(block.id, { width: w, height: h, ...(block.arrange === "small" ? { arrange: "doc" } : {}) })} />
        )}
        {live !== null && <span className="pe-image-size" aria-hidden>{live}px</span>}
      </div>
      <button type="button" className={`pe-rep${isRep ? " is-selected" : ""}`} onClick={(e) => { e.stopPropagation(); s.setCover(block.id); s.say("대표 사진으로 정했어요."); }}>
        {isRep && <Check size={icon.xs} aria-hidden />} 대표
      </button>
      <figcaption><TextEditable className="pe-caption" value={block.caption ?? ""} label="사진 설명" placeholder="사진 설명을 입력하세요." onChange={(caption) => s.update(block.id, { caption })} /></figcaption>
    </figure>
  );
}
