// What each block type looks like. Photos, videos and stickers preview the chosen file in this tab only.
import type { CSSProperties } from "react";
import { Check, FolderOpen, MapPin, Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { FONT_FAMILY, type Block, type Look } from "@/utils/post-editor-config";
import { TextEditable } from "./text-editable";
import { RichTextEditable } from "./rich-text-editable";
import { PlaceMap } from "@/components/map/place-map";
import { LinkCard } from "@/components/blog/link-card";

const LIST_STYLE: Record<string, string> = { 기호목록: "is-bullet", 숫자목록: "is-number" };

export function lookStyle(look: Look): CSSProperties {
  return {
    fontFamily: FONT_FAMILY[look.font] ?? "var(--pe-font)",
    fontSize: `calc(${Number(look.size)} * var(--pe-px))`,
    lineHeight: Number.parseInt(look.lineHeight, 10) / 100,
    textAlign: look.align as CSSProperties["textAlign"],
    color: look.fontColor || undefined,
    background: look.bgColor || undefined,
  };
}

export function BlockBody({ s, block, first }: { s: PostEditorState; block: Block; first: boolean }) {
  const set = (patch: Partial<Block>) => s.update(block.id, patch);
  switch (block.type) {
    case "text":
      return (
        <RichTextEditable className={`pe-text ${LIST_STYLE[block.look.list] ?? ""} ${block.look.format === "소제목" ? "is-heading" : ""}`}
          style={lookStyle(block.look)} doc={block.doc} value={block.text} label="본문"
          placeholder={first ? "나의 일상을 기록해보세요!" : ""} onChange={(doc, text) => set({ doc, text })} />
      );
    case "quotation":
      return (
        <blockquote className={`pe-quote is-${block.variant}`}>
          <TextEditable className="pe-quote-text" style={lookStyle(block.look)} value={block.text} label="인용구 내용" placeholder="내용을 입력하세요." onChange={(text) => set({ text })} />
          {(s.selected === block.id || block.sub) && (
            <TextEditable className="pe-quote-cite" value={block.sub} label="출처" placeholder="출처 입력" onChange={(sub) => set({ sub })} />
          )}
        </blockquote>
      );
    case "divider":
      return <div className={`pe-divider is-${block.variant}`}><hr /></div>;
    case "image": {
      const isRep = (s.blocks.some((b) => b.id === s.cover) ? s.cover : s.blocks.find((b) => b.type === "image")?.id) === block.id;
      return (
        <figure className={`pe-media pe-image is-${block.arrange}`}>
          {block.src ? <img loading="lazy" src={block.src} alt={block.sub || "사진"} style={block.width ? { width: block.width, maxWidth: "100%", height: "auto" } : undefined} /> : <div className="pe-media-empty" aria-hidden />}
          <button type="button" className={`pe-rep${isRep ? " is-selected" : ""}`} onClick={(e) => { e.stopPropagation(); s.setCover(block.id); s.say("대표 사진으로 정했어요."); }}>
            {isRep && <Check size={icon.xs} aria-hidden />} 대표
          </button>
          <figcaption><TextEditable className="pe-caption" value={block.caption ?? ""} label="사진 설명" placeholder="사진 설명을 입력하세요." onChange={(caption) => set({ caption })} /></figcaption>
        </figure>
      );
    }
    case "code":
      return (
        <div className={`pe-code is-${block.variant}`}>
          <textarea value={block.text} placeholder="내용을 입력하세요." aria-label="소스코드" spellCheck={false} style={{ textAlign: block.align }} onChange={(e) => set({ text: e.target.value })} />
        </div>
      );
    case "table":
      return (
        <div className={`pe-table-wrap is-${block.variant}${block.arrange === "small" ? " is-fit" : ""}`}>
          <table className={`pe-table${block.border ? ` is-border-${block.border}` : ""}`} style={block.borderColor ? ({ "--pe-table-border": block.borderColor } as CSSProperties) : undefined}>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>
                      <input value={cell} aria-label={`${r + 1}행 ${c + 1}열`} onChange={(e) => set({ rows: block.rows.map((x, i) => (i === r ? x.map((y, j) => (j === c ? e.target.value : y)) : x)) })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {s.selected === block.id && (
            <>
              <button type="button" className="pe-cell-add is-col" aria-label="열 추가" onClick={() => set({ rows: block.rows.map((x) => [...x, ""]) })}><Plus size={icon.xxs} /></button>
              <button type="button" className="pe-cell-add is-row" aria-label="행 추가" onClick={() => set({ rows: [...block.rows, block.rows[0].map(() => "")] })}><Plus size={icon.xxs} /></button>
            </>
          )}
        </div>
      );
    case "oglink":
      return block.link ? <LinkCard link={block.link} live={false} /> : null;
    case "place":
      return (
        <div className={`pe-place is-${block.variant}`}>
          {block.variant !== "text" && (block.place ? <PlaceMap place={block.place} className="pe-place-live" /> : <div className="pe-place-map" aria-hidden><MapPin size={icon.hero} /></div>)}
          <div className="pe-place-text"><strong>{block.text || "장소"}</strong><span>{block.sub}</span></div>
        </div>
      );
    case "file":
      return (
        <div className="pe-card pe-file">
          <FolderOpen size={icon.xl} aria-hidden />
          <span className="pe-file-name">{block.sub || "파일"}</span>
          {s.selected === block.id && <Check size={icon.lg} className="pe-file-check" aria-hidden />}
        </div>
      );
  }
}
