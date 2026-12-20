// A TipTap 본문 drawn with the same formatting it was written with (명세 (1)-필수2 "렌더링"). Built from React elements node by
// node, never from HTML, so text cannot become markup (XSS): only the nodes and marks of rich-doc.ts are drawn, links only
// with http(s), styles only from the checked values. Photos come from /api/media; attached files are listed under the post
// (blog-post), so file nodes are skipped here. Used by the post page, the editor preview and the 마크다운 미리보기.
import { type CSSProperties, type ReactNode, useSyncExternalStore } from "react";
import type { JSONContent } from "@tiptap/core";
import { MapPin } from "lucide-react";
import { icon } from "@/ui/theme";
import { FONT_FAMILY } from "@/utils/post-editor-config";
import { PlaceDirections } from "@/components/map/place-directions";
import { LinkCard } from "./link-card";
import { ZoomPhoto } from "./photo-viewer";
import { cleanNode, FONT_NAME, PHONE_SCREEN, type PhotoSizes, photoUrl, SAFE_HREF, smallPhotoUrl, topPhotoId } from "@/utils/rich-doc";

type Align = CSSProperties["textAlign"];

function markWrap(mark: NonNullable<JSONContent["marks"]>[number], child: ReactNode, key: string): ReactNode {
  const a = mark.attrs ?? {};
  switch (mark.type) {
    case "bold": return <strong key={key}>{child}</strong>;
    case "italic": return <em key={key}>{child}</em>;
    case "underline": return <u key={key}>{child}</u>;
    case "strike": return <s key={key}>{child}</s>;
    case "code": return <code key={key} className="bl-rich-inline-code">{child}</code>;
    case "superscript": return <sup key={key}>{child}</sup>;
    case "subscript": return <sub key={key}>{child}</sub>;
    // 문장 의견 (#610): put in by utils/post-opinions.ts after cleaning, never part of a saved document.
    case "opinion": return <mark key={key} className={`bl-op-quote${a.open ? " is-open" : ""}`}>{child}</mark>;
    case "highlight": return <mark key={key} style={{ background: a.color }}>{child}</mark>;
    case "link": return SAFE_HREF(a.href) ? <a key={key} href={a.href} target="_blank" rel="noopener noreferrer nofollow">{child}</a> : child;
    case "textStyle": {
      const font = typeof a.fontFamily === "string" && FONT_NAME(a.fontFamily) ? FONT_FAMILY[a.fontFamily] ?? a.fontFamily : undefined;
      return <span key={key} style={{ color: a.color, background: a.backgroundColor, fontFamily: font, fontSize: a.fontSize, lineHeight: a.lineHeight }}>{child}</span>;
    }
    default: return child;
  }
}

/** What drawing a photo needs from the whole post: the uploaded sizes, the photo on the first screen, and whether this is a phone. */
type Photos = { sizes?: PhotoSizes; top: string | null; phone: boolean };

/**
 * Whether the screen is a phone's width (#629). The address is chosen here and not by <picture>: React sets a photo's src
 * before the photo is inside its <picture>, so a phone would fetch the original as well.
 */
const phoneQuery = () => (typeof window === "undefined" ? undefined : window.matchMedia?.(PHONE_SCREEN));
const onPhoneChange = (change: () => void) => {
  const query = phoneQuery();
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
};
const usePhoneScreen = () => useSyncExternalStore(onPhoneChange, () => !!phoneQuery()?.matches, () => false);

function draw(node: JSONContent, key: string, title: string, photos: Photos): ReactNode {
  const kids = () => (node.content ?? []).map((c, i) => draw(c, `${key}.${i}`, title, photos));
  const a = node.attrs ?? {};
  const align = { textAlign: a.textAlign as Align };
  switch (node.type) {
    case "text": return (node.marks ?? []).reduceRight<ReactNode>((child, m, i) => markWrap(m, child, `${key}m${i}`), node.text);
    case "hardBreak": return <br key={key} />;
    case "opinionMark": return <button key={key} type="button" className="bl-op-mark" data-op-key={a.key} data-count={a.count || undefined} aria-expanded={!!a.open} aria-label={a.count ? `이 문장의 의견 ${a.count}개` : "의견 쓰는 문장"} />;
    case "paragraph": return <p key={key} data-text="" style={align}>{node.content?.length ? kids() : <br />}</p>;
    case "heading": {
      const H = `h${Math.min(Math.max(Number(a.level) || 3, 2), 6)}` as "h2";
      return <H key={key} data-text="" style={align}>{kids()}</H>;
    }
    case "bulletList": return <ul key={key}>{kids()}</ul>;
    case "orderedList": return <ol key={key} start={a.start} type={a.type}>{kids()}</ol>;
    case "listItem": return <li key={key}>{kids()}</li>;
    case "blockquote": return <blockquote key={key} className={`bl-rich-quote is-${a.variant ?? "default"}`}>{kids()}</blockquote>;
    case "horizontalRule": return <hr key={key} className={`bl-rich-hr is-${a.variant ?? "default"}`} />;
    case "codeBlock": return <pre key={key} className="bl-rich-code" style={a.align ? { textAlign: a.align } : undefined}><code>{(node.content ?? []).map((c) => c.text ?? "").join("")}</code></pre>;
    case "table": return <table key={key} className={`bl-rich-table${a.width === "full" ? " is-full" : ""}${a.border ? ` is-border-${a.border}` : ""}`} style={a.borderColor ? ({ "--pe-table-border": a.borderColor } as CSSProperties) : undefined}><tbody>{kids()}</tbody></table>;
    case "tableRow": return <tr key={key}>{kids()}</tr>;
    case "tableHeader": return <th key={key} colSpan={a.colspan} rowSpan={a.rowspan} style={{ background: a.cellBg }}>{kids()}</th>;
    case "tableCell": return <td key={key} colSpan={a.colspan} rowSpan={a.rowspan} style={{ background: a.cellBg }}>{kids()}</td>;
    case "image": {
      if (typeof a.src !== "string" || !a.src.startsWith("photo:")) return null;
      const id = a.src.slice(6);
      // The place a photo takes is kept before it arrives (CLS): its saved size, or else the uploaded one (#624). The size
      // it is shown at still comes only from a.width and the styles.
      const size = a.width && a.height ? { width: a.width, height: a.height } : photos.sizes?.[id];
      const first = id === photos.top;
      const img = <ZoomPhoto key={key} className={`bl-rich-image is-${a.arrange ?? "doc"}`} src={photos.phone ? smallPhotoUrl(id) : photoUrl(id)} data-full={photoUrl(id)} alt={a.alt || a.title || `${title} 사진`} loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined}
        width={size?.width ?? a.width} height={size?.height ?? a.height} style={a.width ? { width: a.width } : undefined} />;
      // 사진 설명 (A5): 편집기에서 쓴 설명(image.title)을 사진 아래에.
      return a.title ? <figure key={key} className="bl-rich-figure">{img}<figcaption>{a.title}</figcaption></figure> : img;
    }
    case "place": {
      const line = <p className="bl-rich-place"><MapPin size={icon.sm} aria-hidden /> <b>{a.name}</b>{a.address ? ` · ${a.address}` : ""}</p>;
      if (a.mapType === "text" || typeof a.lat !== "number" || typeof a.lng !== "number") return <div key={key}>{line}</div>;
      return <figure key={key} className="bl-rich-map"><PlaceDirections place={{ name: a.name ?? "장소", address: a.address ?? "", lat: a.lat, lng: a.lng, provider: a.provider === "google" ? "google" : "naver" }} />{line}</figure>;
    }
    case "oglink": return typeof a.url === "string" ? <LinkCard key={key} link={{ url: a.url, title: a.title, description: a.description, image: a.image, siteName: a.siteName }} /> : null;
    case "file": return null;
    default: return <>{kids()}</>;
  }
}

/** The document, cleaned to what the server allows before drawing (a post saved before the rules changed draws safely too). */
export function RichDocView({ doc, title = "글", className = "bl-rich", photoSizes, decorate }: { doc: JSONContent; title?: string; className?: string; photoSizes?: PhotoSizes; decorate?: (clean: JSONContent) => JSONContent }) {
  const safe = cleanNode(doc)[0] ?? { type: "doc" };
  const clean = decorate ? decorate(safe) : safe;
  const photos: Photos = { sizes: photoSizes, top: topPhotoId(safe), phone: usePhoneScreen() };
  return (
    <div className={className}>
      {(clean.content ?? []).map((n, i) => {
        const drawn = draw(n, String(i), title, photos);
        // Blocks other than text carry the editor's 정렬 as attrs.align (paragraphs use textAlign instead).
        const align = n.attrs?.align;
        return drawn && (align === "center" || align === "right") ? <div key={i} className={`bl-rich-align is-${align}`}>{drawn}</div> : drawn;
      })}
    </div>
  );
}
