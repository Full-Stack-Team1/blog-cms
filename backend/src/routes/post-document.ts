// 글 본문(TipTap JSON) 검증과 검색용 글자 (button_action.md 0-1). No Workers imports, so it is unit-tested.
// Drafts (posts.ts) and publishing (feat/backend-post-publish) use the same PostDocument.
// The body is stored as JSON and drawn by TipTap, never inserted as HTML; this check keeps only the node and mark
// types the editor makes, and for each of them only the attrs it uses, with their value shapes. Values that TipTap
// writes into style="" (alignment, colours, font, size) are checked by shape, so a hand-made request cannot slip CSS in.
import { z } from "zod";
import type { TipTapDoc, TipTapNode } from "@api/posts";

export const TITLE_MAX = 100;
/** Top-level blocks (doc.content). */
export const BLOCKS_MAX = 300;
/** Characters of one paragraph (a block that holds text directly). */
export const BLOCK_TEXT_MAX = 10_000;
/** JSON size of the body. The server-wide JSON limit is 1MB, so this is checked here. */
export const DOC_BYTES_MAX = 200 * 1024;
/** Nesting depth (lists in tables in quotes ...); stops absurdly deep bodies from costing CPU. */
export const DEPTH_MAX = 20;
/** All nodes of one body, text pieces included. */
export const NODES_MAX = 20_000;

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
const MEDIA_ID = { image: /^photo:[A-Za-z0-9_-]{1,64}$/, file: /^file:[A-Za-z0-9_-]{1,64}$/ } as const;
/** 링크 카드 (2-7, #342): an http(s) address of at most 2048 characters, no spaces. */
const WEB_URL = (v: unknown): boolean => typeof v === "string" && v.length <= 2048 && /^https?:\/\/\S+$/i.test(v);

/**
 * The attrs each node and mark may carry (button_action.md 0-1 table). A name missing here is refused; null is always
 * accepted because TipTap sends unset attrs as null. "Required" attrs and the photo/file id shape of src
 * are checked separately in checkNode/checkMarks, so those get their own message.
 */
export const ATTRS: Record<string, Record<string, Check>> = {
  paragraph: { textAlign: TEXT_ALIGN },
  heading: { level: int(1, 6), textAlign: TEXT_ALIGN },
  bulletList: {},
  orderedList: { start: int(1, 10_000), type: oneOf("1", "a", "A", "i", "I") },
  listItem: {},
  blockquote: { align: BLOCK_ALIGN, variant: STYLE_NAME },
  horizontalRule: { align: BLOCK_ALIGN, variant: STYLE_NAME },
  codeBlock: { language: pattern(/^[A-Za-z0-9+#-]{1,30}$/), align: BLOCK_ALIGN, variant: STYLE_NAME },
  // width: 표 너비 버튼(2026-12-11 팀장), auto = 내용 너비 · full = 문서 너비.
  table: { align: BLOCK_ALIGN, variant: STYLE_NAME, border: STYLE_NAME, borderColor: COLOR, width: oneOf("auto", "full") }, // borderColor: 표 테두리 색(A2, 2026-12-13)
  tableRow: {},
  tableHeader: { colspan: int(1, 100), rowspan: int(1, 100), colwidth: (v) => Array.isArray(v) && v.length <= 100 && v.every(num(0, 5000)), cellBg: COLOR },
  tableCell: { colspan: int(1, 100), rowspan: int(1, 100), colwidth: (v) => Array.isArray(v) && v.length <= 100 && v.every(num(0, 5000)), cellBg: COLOR },
  image: { src: text(80), alt: text(180), title: text(180), width: int(1, 10_000), height: int(1, 10_000), align: BLOCK_ALIGN, arrange: oneOf("small", "doc", "side", "inline") }, // inline: 글자처럼 변환(2026-12-11 팀장)
  file: { src: text(80), name: text(180), size: int(0, Number.MAX_SAFE_INTEGER), align: BLOCK_ALIGN },
  place: { id: text(100), name: text(100), address: text(200), lat: num(-90, 90), lng: num(-180, 180), provider: oneOf("naver", "google"), mapType: oneOf("image", "text"), align: BLOCK_ALIGN },
  // 링크 카드 (#342): what POST /api/link-preview answered when the card was put in. Stored as it is; never fetched again.
  oglink: { url: WEB_URL, title: text(100), description: text(300), image: WEB_URL, siteName: text(100), align: BLOCK_ALIGN },
  hardBreak: {},
  text: {},
};

export const MARK_ATTRS: Record<string, Record<string, Check>> = {
  bold: {},
  italic: {},
  underline: {},
  strike: {},
  code: {}, // inline code (`text` in markdown, #606); no attrs
  superscript: {},
  subscript: {},
  textStyle: {
    color: COLOR,
    backgroundColor: COLOR,
    fontFamily: pattern(/^[\p{L}\p{N} ,'"-]{1,100}$/u),
    fontSize: pattern(/^\d{1,3}(\.\d{1,2})?(px|pt|em|rem|%)$/),
    lineHeight: pattern(/^\d{1,3}(\.\d{1,2})?(%|px|em)?$/),
  },
  highlight: { color: COLOR },
  link: { href: pattern(/^https?:\/\/[^\s]+$/i), target: oneOf("_blank"), rel: pattern(/^[a-z ]{0,60}$/) },
};

const INLINE_NODES = new Set(["text", "hardBreak"]);
const NODE_KEYS = new Set(["type", "attrs", "content", "marks", "text"]);

/** Messages for attrs users can actually get wrong; anything else gets the general one. */
const ATTR_MESSAGE: Record<string, string> = {
  href: "링크는 http:// 또는 https://로 시작해야 합니다.",
  color: "글자색·배경색 값이 올바르지 않습니다.",
  backgroundColor: "글자색·배경색 값이 올바르지 않습니다.",
  cellBg: "글자색·배경색 값이 올바르지 않습니다.",
  fontFamily: "서체 이름이 올바르지 않습니다.",
  level: "제목 크기(level)는 1~6만 쓸 수 있어요.",
};

type Issue = { message: string; path: (string | number)[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks attrs against the allowed names and value shapes. Returns the attrs (or null when absent or not an object). */
function checkAttrs(attrs: unknown, allowed: Record<string, Check>, path: (string | number)[], issues: Issue[]): Record<string, unknown> | null {
  if (attrs === undefined) return null;
  if (!isRecord(attrs)) {
    issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
    return null;
  }
  for (const [name, value] of Object.entries(attrs)) {
    const check = Object.hasOwn(allowed, name) ? allowed[name] : undefined;
    if (value === null && check) continue;
    if (!check || !check(value)) issues.push({ message: ATTR_MESSAGE[name] ?? "본문 형식이 올바르지 않습니다.", path: [...path, name] });
  }
  return attrs;
}

function checkMarks(marks: unknown, path: (string | number)[], issues: Issue[]) {
  if (marks === undefined) return;
  if (!Array.isArray(marks)) {
    issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
    return;
  }
  marks.forEach((mark, i) => {
    const at = [...path, i];
    if (!isRecord(mark) || typeof mark.type !== "string" || !Object.hasOwn(MARK_ATTRS, mark.type) || Object.keys(mark).some((k) => k !== "type" && k !== "attrs")) {
      issues.push({ message: "본문에 쓸 수 없는 글자 서식이 있습니다.", path: at });
      return;
    }
    const attrs = checkAttrs(mark.attrs, MARK_ATTRS[mark.type], [...at, "attrs"], issues);
    if (mark.type === "link" && (attrs?.href === undefined || attrs.href === null)) {
      issues.push({ message: ATTR_MESSAGE.href, path: [...at, "attrs", "href"] });
    }
  });
}

interface Walk {
  issues: Issue[];
  nodes: number;
}

/** Checks one node and its children; a block that holds text directly is held to the paragraph limit. */
function checkNode(node: unknown, path: (string | number)[], depth: number, walk: Walk): void {
  walk.nodes += 1;
  if (walk.nodes > NODES_MAX) return;
  if (depth > DEPTH_MAX) {
    walk.issues.push({ message: "본문이 너무 깊게 겹쳐 있습니다.", path });
    return;
  }
  if (!isRecord(node) || typeof node.type !== "string" || Object.keys(node).some((key) => !NODE_KEYS.has(key))) {
    walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
    return;
  }
  const { type } = node;
  if (!Object.hasOwn(ATTRS, type)) {
    walk.issues.push({ message: `본문에 쓸 수 없는 요소가 있습니다(${type.slice(0, 30)}).`, path: [...path, "type"] });
    return;
  }
  const attrs = checkAttrs(node.attrs, ATTRS[type], [...path, "attrs"], walk.issues);

  if (type === "text") {
    if (typeof node.text !== "string" || node.text === "" || node.content !== undefined) {
      walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
    }
    checkMarks(node.marks, [...path, "marks"], walk.issues);
    return;
  }
  if (node.text !== undefined || node.marks !== undefined) {
    walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
  }
  if (type === "heading" && (attrs?.level === undefined || attrs.level === null)) {
    walk.issues.push({ message: ATTR_MESSAGE.level, path: [...path, "attrs", "level"] });
  }
  if ((type === "image" || type === "file") && (typeof attrs?.src !== "string" || !MEDIA_ID[type].test(attrs.src))) {
    const what = type === "image" ? "사진" : "파일";
    walk.issues.push({ message: `${what}은 업로드한 ${what}만 넣을 수 있어요.`, path: [...path, "attrs", "src"] });
  }
  if (type === "oglink" && !WEB_URL(attrs?.url)) {
    walk.issues.push({ message: "링크 카드 주소는 http:// 또는 https://로 시작해야 합니다.", path: [...path, "attrs", "url"] });
  }
  if (node.content === undefined) return;
  if (type === "oglink") {
    walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path: [...path, "content"] });
    return;
  }
  if (!Array.isArray(node.content)) {
    walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path: [...path, "content"] });
    return;
  }
  let directText = 0;
  node.content.forEach((child, i) => {
    checkNode(child, [...path, "content", i], depth + 1, walk);
    if (isRecord(child) && child.type === "text" && typeof child.text === "string") directText += child.text.length;
  });
  if (directText > BLOCK_TEXT_MAX) {
    walk.issues.push({ message: `문단 하나는 ${BLOCK_TEXT_MAX.toLocaleString("en-US")}자까지 쓸 수 있어요.`, path });
  }
}

/** Every problem of a body, with where it is (path from doc). Empty when the body can be saved. */
export function docIssues(doc: unknown): Issue[] {
  if (!isRecord(doc) || doc.type !== "doc" || !Array.isArray(doc.content) || Object.keys(doc).some((k) => k !== "type" && k !== "content")) {
    return [{ message: "본문 형식이 올바르지 않습니다.", path: [] }];
  }
  if (new TextEncoder().encode(JSON.stringify(doc)).length > DOC_BYTES_MAX) {
    return [{ message: "본문은 200KB까지 저장할 수 있어요.", path: [] }];
  }
  if (doc.content.length > BLOCKS_MAX) {
    return [{ message: `본문 블록은 ${BLOCKS_MAX}개까지 쓸 수 있어요.`, path: ["content"] }];
  }
  const walk: Walk = { issues: [], nodes: 0 };
  doc.content.forEach((block, i) => {
    if (isRecord(block) && typeof block.type === "string" && INLINE_NODES.has(block.type)) {
      walk.issues.push({ message: "본문 형식이 올바르지 않습니다.", path: ["content", i] });
      return;
    }
    checkNode(block, ["content", i], 1, walk);
  });
  if (walk.nodes > NODES_MAX) return [{ message: "본문이 너무 큽니다.", path: [] }];
  return walk.issues.slice(0, 20);
}

/** Body of POST /api/posts/drafts and PUT /api/posts/drafts/:id (and publishing later). */
export const PostDocument = z.strictObject({
  title: z.string({ error: "제목을 글자로 보내 주세요." }).max(TITLE_MAX, `제목은 ${TITLE_MAX}자까지 쓸 수 있어요.`),
  doc: z.custom<TipTapDoc>().superRefine((doc, ctx) => {
    for (const issue of docIssues(doc)) ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
  }),
});

/**
 * 검색용 글자(plain_text): only the words of text nodes. Block boundaries (paragraphs, list items, table cells,
 * nested blocks included) and hardBreak become line breaks; pieces inside one block are joined as they are,
 * because bold or a link splits one word into pieces, while joining two blocks would make a word that was never written.
 */
export function plainText(doc: TipTapDoc): string {
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    if (line.trim() !== "") lines.push(line);
    line = "";
  };
  const visit = (node: TipTapNode) => {
    if (node.type === "text") {
      line += node.text ?? "";
      return;
    }
    if (node.type === "hardBreak") {
      flush();
      return;
    }
    if (node.type === "oglink") {
      // 링크 카드의 제목·설명도 검색되게 한 줄씩 (#342).
      flush();
      for (const value of [node.attrs?.title, node.attrs?.description]) if (typeof value === "string" && value.trim() !== "") lines.push(value);
      return;
    }
    flush();
    node.content?.forEach(visit);
    flush();
  };
  doc.content.forEach(visit);
  flush();
  return lines.join("\n");
}
