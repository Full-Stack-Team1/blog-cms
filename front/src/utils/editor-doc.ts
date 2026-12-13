// The editor's blocks ↔ the server's TipTap document (button_action.md 0-1). 본문 boxes keep their TipTap content and look;
// 인용구 → blockquote, 소스코드 → codeBlock, 구분선 → horizontalRule, 표 → table, uploaded photos and files → image·file.
// Reading back groups the text nodes in a row into one 본문 box. No DOM, so it is unit-tested.
import type { JSONContent } from "@tiptap/core";
import { newBlock, type Block } from "@/utils/post-editor-config";
import { applyLook, cleanNode, plainText, textToNodes } from "@/utils/rich-doc";

/** A photo block shows /api/media/<id> once it is uploaded; the document keeps it as photo:<id>. */
const MEDIA = "/api/media/";
const RICH = new Set(["paragraph", "heading", "bulletList", "orderedList"]);
/** Non-text blocks keep the 정렬 chosen in the editor; left is the default, so it is left out. */
const aligned = (b: Block) => (b.align === "left" ? {} : { align: b.align });
const cell = (text: string): JSONContent => ({ type: "tableCell", content: textToNodes(text).length ? textToNodes(text) : [{ type: "paragraph" }] });

function blockNodes(b: Block): JSONContent[] {
  switch (b.type) {
    case "text": {
      const body = b.doc ? (b.doc.content ?? []) : textToNodes(b.text);
      const kept = body.filter((n) => plainText(n).trim() !== "" || n.type === "hardBreak");
      return applyLook(kept, b.look);
    }
    case "quotation": {
      const lines = textToNodes(b.text);
      if (b.sub.trim()) lines.push({ type: "paragraph", content: [{ type: "text", text: `— ${b.sub.trim()}` }] });
      return lines.length ? [{ type: "blockquote", attrs: { variant: b.variant, align: b.align }, content: lines }] : [];
    }
    case "code": return b.text.trim() ? [{ type: "codeBlock", attrs: { variant: b.variant, ...aligned(b) }, content: [{ type: "text", text: b.text }] }] : [];
    case "divider": return [{ type: "horizontalRule", attrs: { variant: b.variant, ...aligned(b) } }];
    case "table": return b.rows.some((r) => r.some((c) => c.trim())) ? [{ type: "table", attrs: { width: b.arrange === "small" ? "auto" : "full", ...(b.border ? { border: b.border } : {}), ...(b.borderColor ? { borderColor: b.borderColor } : {}), ...aligned(b) }, content: b.rows.map((r) => ({ type: "tableRow", content: r.map(cell) })) }] : [];
    case "image": return b.src.startsWith(MEDIA) ? [{ type: "image", attrs: { src: `photo:${b.src.slice(MEDIA.length)}`, arrange: b.arrange, ...(b.caption?.trim() ? { title: b.caption.trim().slice(0, 180) } : {}), ...(b.width ? { width: b.width } : {}), ...(b.height ? { height: b.height } : {}), ...aligned(b) } }] : [];
    case "place": return b.place ? [{ type: "place", attrs: { ...b.place, mapType: b.variant === "text" ? "text" : "image", ...aligned(b) } }] : [];
    case "file": return b.src.startsWith("file:") ? [{ type: "file", attrs: { src: b.src, name: b.sub, size: b.size ?? 0, ...aligned(b) } }] : [];
    case "oglink": return b.link ? [{ type: "oglink", attrs: { url: b.link.url, title: b.link.title?.slice(0, 100), description: b.link.description?.slice(0, 300), image: b.link.image, siteName: b.link.siteName?.slice(0, 100), ...aligned(b) } }] : [];
    default: return [];
  }
}

/** A document node as sent to and read from the server (every node has its type). */
export type DocJson = { type: string; text?: string; attrs?: Record<string, any>; content?: DocJson[]; marks?: { type: string; attrs?: Record<string, unknown> }[] };

/** The editor's blocks as the document the server takes (anything it would refuse is dropped, see rich-doc.ts). */
export function toDoc(blocks: Block[]): DocJson {
  const content = cleanNode({ type: "doc", content: blocks.flatMap(blockNodes) })[0]?.content ?? [];
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] } as DocJson;
}

/** A saved document back into editor blocks: text nodes in a row become one 본문 box, the rest their own block. */
export function toBlocks(doc: JSONContent): Block[] {
  const out: Block[] = [];
  let run: JSONContent[] = [];
  const flush = () => {
    if (run.some((n) => plainText(n).trim())) out.push({ ...newBlock("text"), text: run.map(plainText).join("\n"), doc: { type: "doc", content: run } });
    run = [];
  };
  for (const n of doc.content ?? []) {
    if (RICH.has(n.type ?? "")) { run.push(n); continue; }
    flush();
    const a = n.attrs ?? {};
    const before = out.length;
    const src = typeof a.src === "string" ? a.src : "";
    if (n.type === "image" && src.startsWith("photo:")) out.push({ ...newBlock("image"), src: `${MEDIA}${src.slice(6)}`, arrange: a.arrange ?? "doc", caption: typeof a.title === "string" ? a.title : "", width: typeof a.width === "number" ? a.width : undefined, height: typeof a.height === "number" ? a.height : undefined });
    else if (n.type === "file" && src.startsWith("file:")) out.push({ ...newBlock("file"), src, sub: a.name ?? "파일", size: a.size ?? 0 });
    else if (n.type === "oglink" && typeof a.url === "string") out.push({ ...newBlock("oglink"), link: { url: a.url, title: a.title ?? null, description: a.description ?? null, image: a.image ?? null, siteName: a.siteName ?? null } });
    else if (n.type === "place" && typeof a.lat === "number" && typeof a.lng === "number") {
      const place = { id: String(a.id ?? ""), name: String(a.name ?? "장소"), address: String(a.address ?? ""), lat: a.lat, lng: a.lng, provider: a.provider === "google" ? "google" as const : "naver" as const };
      out.push({ ...newBlock("place", a.mapType === "text" ? "text" : "image"), text: place.name, sub: place.address, place });
    } else if (n.type === "blockquote") {
      const lines = (n.content ?? []).map(plainText);
      const cite = lines.at(-1)?.startsWith("— ") ? lines.pop()!.slice(2) : "";
      out.push({ ...newBlock("quotation", a.variant ?? "default"), text: lines.join("\n"), sub: cite });
    } else if (n.type === "codeBlock") out.push({ ...newBlock("code", a.variant ?? "default"), text: plainText(n) });
    else if (n.type === "horizontalRule") out.push(newBlock("divider", a.variant ?? "default"));
    else if (n.type === "table") out.push({ ...newBlock("table"), arrange: n.attrs?.width === "full" ? "doc" : "small", border: typeof a.border === "string" ? a.border : undefined, borderColor: typeof a.borderColor === "string" ? a.borderColor : undefined, rows: (n.content ?? []).map((r) => (r.content ?? []).map((c) => plainText(c))) });
    else if (plainText(n).trim()) out.push({ ...newBlock("text"), text: plainText(n) });
    // A saved 정렬 wins over the block's default (quotes start centred, the rest left).
    if (out.length > before && n.type !== "paragraph" && (a.align === "left" || a.align === "center" || a.align === "right")) out[out.length - 1] = { ...out[out.length - 1], align: a.align };
  }
  flush();
  return out;
}
