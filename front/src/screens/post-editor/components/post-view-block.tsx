// One block in the post view (same width and look as the editor, no edit marks). Text is drawn as text only (no HTML); a 본문 box with TipTap content is drawn by RichDocView.
import { FolderOpen, MapPin } from "lucide-react";
import { icon } from "@/ui/theme";
import type { Block } from "@/utils/post-editor-config";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { PlaceDirections } from "@/components/map/place-directions";
import { LinkCard } from "@/components/blog/link-card";
import { lookStyle } from "./block-body";

const LIST_STYLE: Record<string, string> = { 기호목록: "is-bullet", 숫자목록: "is-number" };

export function PostViewBlock({ block, cover }: { block: Block; cover: boolean }) {
  switch (block.type) {
    case "text":
      if (block.doc && block.text.trim()) return <div className="pe-text" style={lookStyle(block.look)}><RichDocView doc={block.doc} className="bl-rich" /></div>;
      return block.text ? <p className={`pe-text ${LIST_STYLE[block.look.list] ?? ""} ${block.look.format === "소제목" ? "is-heading" : ""}`} style={lookStyle(block.look)}>{block.text}</p> : null;
    case "quotation":
      return (
        <blockquote className={`pe-quote is-${block.variant}`}>
          <p className="pe-quote-text" style={lookStyle(block.look)}>{block.text}</p>
          {block.sub && <p className="pe-quote-cite">{block.sub}</p>}
        </blockquote>
      );
    case "divider":
      return <div className={`pe-divider is-${block.variant}`}><hr /></div>;
    case "image":
      return (
        <figure className={`pe-media pe-image is-${block.arrange}`} style={block.width && block.arrange !== "inline" ? { width: block.width, maxWidth: "100%" } : undefined}>
          {block.src ? <img src={block.src} alt={block.sub || "사진"} loading="lazy" /> : <div className="pe-media-empty" aria-hidden />}
          {cover && <span className="pe-sr">대표 사진</span>}
        </figure>
      );
    case "code":
      return <pre className={`pe-code pe-code-view is-${block.variant}`}><code>{block.text}</code></pre>;
    case "table":
      return (
        <div className={`pe-table-wrap is-view is-${block.variant}${block.arrange === "small" ? " is-fit" : ""}`}>
          <table className="pe-table"><tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>)}</tbody></table>
        </div>
      );
    case "place":
      return (
        <div className={`pe-place is-${block.variant}`}>
          {block.variant !== "text" && (block.place ? <PlaceDirections place={block.place} className="pe-place-live" /> : <div className="pe-place-map" aria-hidden><MapPin size={icon.hero} /></div>)}
          <div className="pe-place-text"><strong>{block.text}</strong><span>{block.sub}</span></div>
        </div>
      );
    case "oglink":
      return block.link ? <LinkCard link={block.link} /> : null;
    case "file":
      return <div className="pe-card pe-file"><FolderOpen size={icon.xl} aria-hidden /><span className="pe-file-name">{block.sub}</span></div>;
  }
}
