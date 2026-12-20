// TipTap 본문 (명세 (1)-필수2, 공동작업규칙 4절 최성원): the editor's extensions, and the rules that turn what the editor holds
// into the document the server takes (backend/src/routes/post-document.ts ATTRS · MARK_ATTRS, button_action.md 0-1).
// Anything the server would refuse is dropped here (an unknown node keeps its text, an unknown mark or attr goes), so a
// 발행 never fails on formatting. No DOM, no React and no TipTap code (the post page uses it too), so it is unit-tested.
import type { JSONContent } from "@tiptap/core";
import type { Look } from "@/utils/post-editor-config";

type Check = (value: unknown) => boolean;
const oneOf = (...allowed: (string | number)[]): Check => (v) => allowed.includes(v as string | number);
const text = (max: number): Check => (v) => typeof v === "string" && v.length <= max;
const pattern = (re: RegExp): Check => (v) => typeof v === "string" && re.test(v);
const int = (min: number, max: number): Check => (v) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const num = (min: number, max: number): Check => (v) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

const COLOR = pattern(/^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+\s*)?\)|[a-z]{3,20})$/i);
const STYLE_NAME = pattern(/^[a-z0-9-]{1,30}$/);
const BLOCK_ALIGN = oneOf("left", "center", "right");
const TEXT_ALIGN = oneOf("left", "center", "right", "justify");
export const FONT_NAME = pattern(/^[\p{L}\p{N} ,'"-]{1,100}$/u);
const FONT_SIZE = pattern(/^\d{1,3}(\.\d{1,2})?(px|pt|em|rem|%)$/);
const LINE_HEIGHT = pattern(/^\d{1,3}(\.\d{1,2})?(%|px|em)?$/);
export const SAFE_HREF = pattern(/^https?:\/\/[^\s]+$/i);

/** Same table as the server's ATTRS (post-document.ts). */
const NODE_ATTRS: Record<string, Record<string, Check>> = {
  doc: {},
  paragraph: { textAlign: TEXT_ALIGN },
  heading: { level: int(1, 6), textAlign: TEXT_ALIGN },
  bulletList: {},
  orderedList: { start: int(1, 10_000), type: oneOf("1", "a", "A", "i", "I") },
  listItem: {},
  blockquote: { align: BLOCK_ALIGN, variant: STYLE_NAME },
  horizontalRule: { align: BLOCK_ALIGN, variant: STYLE_NAME },
  codeBlock: { language: pattern(/^[A-Za-z0-9+#-]{1,30}$/), align: BLOCK_ALIGN, variant: STYLE_NAME },
  table: { align: BLOCK_ALIGN, variant: STYLE_NAME, border: STYLE_NAME, borderColor: COLOR, width: oneOf("auto", "full") },
  tableRow: {},
  tableHeader: { colspan: int(1, 100), rowspan: int(1, 100), cellBg: COLOR },
  tableCell: { colspan: int(1, 100), rowspan: int(1, 100), cellBg: COLOR },
  image: { src: pattern(/^photo:[A-Za-z0-9_-]{1,64}$/), alt: text(180), title: text(180), width: int(1, 10_000), height: int(1, 10_000), align: BLOCK_ALIGN, arrange: oneOf("small", "doc", "side", "inline") },
  file: { src: pattern(/^file:[A-Za-z0-9_-]{1,64}$/), name: text(180), size: int(0, Number.MAX_SAFE_INTEGER), align: BLOCK_ALIGN },
  place: { id: text(100), name: text(100), address: text(200), lat: num(-90, 90), lng: num(-180, 180), provider: oneOf("naver", "google"), mapType: oneOf("image", "text"), align: BLOCK_ALIGN },
  oglink: { url: (v) => SAFE_HREF(v) && (v as string).length <= 2048, title: text(100), description: text(300), image: (v) => SAFE_HREF(v) && (v as string).length <= 2048, siteName: text(100), align: BLOCK_ALIGN },
  hardBreak: {},
  text: {},
};
/** Same table as the server's MARK_ATTRS. */
const MARK_ATTRS: Record<string, Record<string, Check>> = {
  bold: {}, italic: {}, underline: {}, strike: {}, code: {}, superscript: {}, subscript: {},
  textStyle: { color: COLOR, backgroundColor: COLOR, fontFamily: FONT_NAME, fontSize: FONT_SIZE, lineHeight: LINE_HEIGHT },
  highlight: { color: COLOR },
  link: { href: SAFE_HREF, target: oneOf("_blank"), rel: pattern(/^[a-z ]{0,60}$/) },
};
const INLINE = new Set(["text", "hardBreak"]);

function cleanAttrs(attrs: Record<string, unknown> | undefined, allowed: Record<string, Check>): Record<string, unknown> | undefined {
  if (!attrs) return undefined;
  const out = Object.fromEntries(Object.entries(attrs).filter(([k, v]) => v !== null && v !== undefined && Object.hasOwn(allowed, k) && allowed[k](v)));
  return Object.keys(out).length ? out : undefined;
}

function cleanMarks(marks: JSONContent["marks"]): JSONContent["marks"] {
  const out = (marks ?? []).flatMap((m) => {
    if (!Object.hasOwn(MARK_ATTRS, m.type)) return [];
    const attrs = cleanAttrs(m.attrs, MARK_ATTRS[m.type]);
    if (m.type === "link" && !attrs?.href) return [];
    if (m.type === "textStyle" && !attrs) return [];
    return [attrs ? { type: m.type, attrs } : { type: m.type }];
  });
  return out.length ? out : undefined;
}

/** One node as the server takes it; an unknown node gives its children (or its text as a paragraph). */
export function cleanNode(node: JSONContent): JSONContent[] {
  const type = node.type ?? "";
  if (type === "text") {
    if (!node.text) return [];
    const marks = cleanMarks(node.marks);
    return [marks ? { type, text: node.text, marks } : { type, text: node.text }];
  }
  const kids = (node.content ?? []).flatMap(cleanNode);
  if (!Object.hasOwn(NODE_ATTRS, type)) return kids.every((k) => INLINE.has(k.type ?? "")) && kids.length ? [{ type: "paragraph", content: kids }] : kids;
  if (type === "heading" && !int(1, 6)(node.attrs?.level)) return [{ type: "paragraph", ...(kids.length ? { content: kids } : {}) }];
  const attrs = cleanAttrs(node.attrs, NODE_ATTRS[type]);
  if ((type === "image" || type === "file") && !attrs?.src) return [];
  // A link card holds no content; without a usable address it is dropped.
  if (type === "oglink") return attrs?.url ? [{ type, attrs }] : [];
  return [{ type, ...(attrs ? { attrs } : {}), ...(kids.length ? { content: kids } : {}) }];
}

/** Plain text as one paragraph per line (a text box that was never formatted, or an old post). */
export const textToNodes = (value: string): JSONContent[] =>
  value.split("\n").map((l) => l.trim()).filter(Boolean).map((t) => ({ type: "paragraph", content: [{ type: "text", text: t }] }));

/** All the text of a node, lines kept apart. */
export function plainText(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  const inner = (node.content ?? []).map(plainText);
  return ["doc", "bulletList", "orderedList", "listItem", "blockquote", "table", "tableRow"].includes(node.type ?? "") ? inner.join("\n") : inner.join("");
}

const DEFAULT_SIZE = "15";
const DEFAULT_LINE = "180%";
const DEFAULT_FONT = "나눔고딕";

/**
 * A text box's look from the row 2 toolbar (서식 · 서체 · 크기 · 줄간격 · 정렬 · 목록 · 글자색 · 배경색), written into its nodes so
 * the post keeps it: 소제목 → heading 3, 정렬 → textAlign, 목록 → bullet/ordered list, the rest → a textStyle mark on the text
 * that has none of its own. The default look adds nothing.
 */
export function applyLook(nodes: JSONContent[], look: Look): JSONContent[] {
  const style: Record<string, string> = {};
  if (look.font && look.font !== DEFAULT_FONT && FONT_NAME(look.font)) style.fontFamily = look.font;
  if (look.size && look.size !== DEFAULT_SIZE) style.fontSize = `${look.size}px`;
  if (look.lineHeight && look.lineHeight !== DEFAULT_LINE && LINE_HEIGHT(look.lineHeight)) style.lineHeight = look.lineHeight;
  if (look.fontColor && COLOR(look.fontColor)) style.color = look.fontColor;
  if (look.bgColor && COLOR(look.bgColor)) style.backgroundColor = look.bgColor;
  const styled = (n: JSONContent): JSONContent => {
    if (n.type === "text") {
      if (!Object.keys(style).length) return n;
      const own = n.marks?.find((m) => m.type === "textStyle");
      const marks = own ? n.marks!.map((m) => (m === own ? { ...m, attrs: { ...style, ...m.attrs } } : m)) : [...(n.marks ?? []), { type: "textStyle", attrs: style }];
      return { ...n, marks };
    }
    const content = n.content?.map(styled);
    let out: JSONContent = content ? { ...n, content } : { ...n };
    if ((out.type === "paragraph" || out.type === "heading") && look.align && look.align !== "left" && !out.attrs?.textAlign) out = { ...out, attrs: { ...out.attrs, textAlign: look.align } };
    if (out.type === "paragraph" && look.format === "소제목") out = { ...out, type: "heading", attrs: { ...out.attrs, level: 3 } };
    return out;
  };
  const done = nodes.map(styled);
  const list = look.list === "기호목록" ? "bulletList" : look.list === "숫자목록" ? "orderedList" : null;
  if (!list) return done;
  // Paragraphs (and 소제목) in a row become one list; anything else stays as it is between them.
  const out: JSONContent[] = [];
  for (const n of done) {
    if (n.type === "paragraph" || n.type === "heading") {
      const last = out.at(-1);
      const item = { type: "listItem", content: [n] };
      if (last?.type === list) last.content!.push(item);
      else out.push({ type: list, content: [item] });
    } else out.push(n);
  }
  return out;
}

/** The uploaded width and height of photos, by photo id (GET /api/posts/:id photoSizes, #624). */
export type PhotoSizes = Record<string, { width: number; height: number }>;

/**
 * Phones show the small copy of a photo (GET /api/media/:id?size=small, #629). The same width as PHONE_SCREEN in
 * backend/src/routes/seo-schema.ts, whose preload must name the very photo the screen draws.
 */
export const PHONE_SCREEN = "(max-width: 30rem)";
export const photoUrl = (id: string) => `/api/media/${encodeURIComponent(id)}`;
export const smallPhotoUrl = (id: string) => `${photoUrl(id)}?size=small`;

/** Characters of body text before a photo that still leave it on the first screen (#624). */
export const TOP_PHOTO_TEXT_MAX = 400;

/**
 * The photo a reader sees on the first screen: the body's first photo, when little text comes before it. Same rule as
 * topPhotoId in backend/src/routes/seo-schema.ts, which tells the browser to fetch that photo with the page.
 */
export function topPhotoId(doc: JSONContent): string | null {
  let left = TOP_PHOTO_TEXT_MAX;
  let found: string | null = null;
  // true = stop looking: the photo is found, or the text before it is already too long.
  const visit = (node: JSONContent): boolean => {
    if (node.type === "image") {
      const src: unknown = node.attrs?.src;
      if (typeof src === "string" && src.startsWith("photo:")) found = src.slice(6);
      return true;
    }
    left -= node.text?.length ?? 0;
    return left < 0 || !!node.content?.some(visit);
  };
  visit(doc);
  return found;
}
