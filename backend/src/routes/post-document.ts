// 글 본문(TipTap JSON) 검증과 검색용 글자 (button_action.md 0-1). No Workers imports, so it is unit-tested.
// Drafts (posts.ts) and publishing (feat/backend-post-publish) use the same PostDocument.
// The body is stored as JSON and drawn by TipTap, never inserted as HTML; this check keeps only the node and mark
// types the editor makes, http(s) links, and photo/file ids, so a hand-made request cannot store anything else.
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

const BLOCK_NODES = new Set([
  "paragraph", "heading", "bulletList", "orderedList", "listItem", "blockquote", "horizontalRule", "codeBlock",
  "table", "tableRow", "tableHeader", "tableCell", "image", "place", "file",
]);
const INLINE_NODES = new Set(["text", "hardBreak"]);
const MARKS = new Set(["bold", "italic", "underline", "strike", "superscript", "subscript", "textStyle", "highlight", "link"]);
const NODE_KEYS = new Set(["type", "attrs", "content", "marks", "text"]);

const ATTR_NAME = /^[A-Za-z][A-Za-z0-9]{0,29}$/;
const ATTR_TEXT_MAX = 500;
const HTTP_URL = /^https?:\/\/[^\s]+$/i;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+\s*)?\)|[a-z]{3,20})$/i;
const FONT = /^[\p{L}\p{N} ,'"-]{1,100}$/u;
const MEDIA_ID = { image: /^photo:[A-Za-z0-9_-]{1,64}$/, file: /^file:[A-Za-z0-9_-]{1,64}$/ } as const;

type Issue = { message: string; path: (string | number)[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Attribute values are plain data: short text, numbers, true/false, null, or a list of numbers (table column widths). */
function checkAttrs(attrs: unknown, path: (string | number)[], issues: Issue[]): Record<string, unknown> | null {
  if (attrs === undefined) return null;
  if (!isRecord(attrs)) {
    issues.push({ message: "본문 형식이 올바르지 않습니다.", path });
    return null;
  }
  for (const [name, value] of Object.entries(attrs)) {
    const ok =
      ATTR_NAME.test(name) &&
      (value === null ||
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value)) ||
        (typeof value === "string" && value.length <= ATTR_TEXT_MAX) ||
        (Array.isArray(value) && value.length <= 100 && value.every((n) => typeof n === "number" && Number.isFinite(n))));
    if (!ok) issues.push({ message: "본문 형식이 올바르지 않습니다.", path: [...path, name] });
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
    if (!isRecord(mark) || typeof mark.type !== "string" || !MARKS.has(mark.type)) {
      issues.push({ message: "본문에 쓸 수 없는 글자 서식이 있습니다.", path: at });
      return;
    }
    const attrs = checkAttrs(mark.attrs, [...at, "attrs"], issues);
    if (mark.type === "link" && (typeof attrs?.href !== "string" || !HTTP_URL.test(attrs.href))) {
      issues.push({ message: "링크는 http:// 또는 https://로 시작해야 합니다.", path: [...at, "attrs", "href"] });
    }
    for (const key of ["color"] as const) {
      const value = attrs?.[key];
      if (value !== undefined && value !== null && (typeof value !== "string" || !COLOR.test(value))) {
        issues.push({ message: "글자색·배경색 값이 올바르지 않습니다.", path: [...at, "attrs", key] });
      }
    }
    const font = attrs?.fontFamily;
    if (font !== undefined && font !== null && (typeof font !== "string" || !FONT.test(font))) {
      issues.push({ message: "서체 이름이 올바르지 않습니다.", path: [...at, "attrs", "fontFamily"] });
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
  if (!BLOCK_NODES.has(type) && !INLINE_NODES.has(type)) {
    walk.issues.push({ message: `본문에 쓸 수 없는 요소가 있습니다(${type.slice(0, 30)}).`, path: [...path, "type"] });
    return;
  }
  const attrs = checkAttrs(node.attrs, [...path, "attrs"], walk.issues);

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
  if (type === "image" || type === "file") {
    const src = attrs?.src;
    if (typeof src !== "string" || !MEDIA_ID[type].test(src)) {
      const what = type === "image" ? "사진" : "파일";
      walk.issues.push({ message: `${what}은 업로드한 ${what}만 넣을 수 있어요.`, path: [...path, "attrs", "src"] });
    }
  }
  if (node.content === undefined) return;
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
    flush();
    node.content?.forEach(visit);
    flush();
  };
  doc.content.forEach(visit);
  flush();
  return lines.join("\n");
}
