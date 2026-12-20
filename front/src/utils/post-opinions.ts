// 문장 의견의 위치 (#610, button_action.md 8-20). Pure functions on the post document: find the sentence of each opinion
// and put the highlight and the ▼ into a copy of the document, which rich-doc-view.tsx then draws. The saved post is never changed.
import type { JSONContent } from "@tiptap/core";

/** The server's shapes (api/opinions.ts). */
export type OpinionAnchor = { quote: string; before: string; after: string };
export type Opinion = { id: string; author: { id: string; nickname: string | null } | null; text: string; createdAt: string; deleted: boolean; canDelete: boolean; /** Signed in and not mine. */ canReport: boolean };
export type OpinionThread = Opinion & { anchor: OpinionAnchor; replies: Opinion[] };
export type OpinionPage = { threads: OpinionThread[]; canWrite: boolean };

export const QUOTE_MAX = 500;
const SIDE = 40;
/** A shorter quote ("이", "그래서") is everywhere, so without matching words around it the sentence counts as edited away. */
const SURE_QUOTE = 8;

/** Where a sentence is now: which text block of the document, and from–to inside its text. */
export type Spot = { block: number; from: number; to: number };
export type Placed = Spot & { key: string; count: number; open: boolean };

const isText = (node: JSONContent) => node.type === "paragraph" || node.type === "heading";
const textOf = (node: JSONContent) => (node.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : "")).join("");

/** The words of every paragraph and heading, in page order (the same order as [data-text] on the page). */
export function blockTexts(doc: JSONContent): string[] {
  if (isText(doc)) return [textOf(doc)];
  return (doc.content ?? []).flatMap(blockTexts);
}

export function anchorAt(text: string, from: number, to: number): OpinionAnchor {
  // Cut by character, not by code unit, so an emoji at the edge stays whole.
  return { quote: text.slice(from, to), before: [...text.slice(0, from)].slice(-SIDE).join(""), after: [...text.slice(to)].slice(0, SIDE).join("") };
}

const sameEnd = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a.at(-1 - n) === b.at(-1 - n)) n += 1; return n; };
const sameStart = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n += 1; return n; };

/** The place whose surroundings look most like when the opinion was written, or null when the sentence is gone. */
export function findSpot(blocks: string[], anchor: OpinionAnchor): Spot | null {
  let best: Spot | null = null;
  let most = -1;
  if (!anchor.quote) return null;
  blocks.forEach((text, block) => {
    for (let from = text.indexOf(anchor.quote); from >= 0; from = text.indexOf(anchor.quote, from + 1)) {
      const to = from + anchor.quote.length;
      const around = sameEnd(text.slice(0, from), anchor.before) + sameStart(text.slice(to), anchor.after);
      const whole = from === 0 && to === text.length && !anchor.before && !anchor.after;
      if (around === 0 && !whole && anchor.quote.length < SURE_QUOTE) continue;
      if (around > most) { most = around; best = { block, from, to }; }
    }
  });
  return best;
}

/** A copy of the document with an `opinion` mark over each sentence and an `opinionMark` (the ▼) right after it. */
export function withOpinions(doc: JSONContent, placed: Placed[]): JSONContent {
  if (!placed.length) return doc;
  let block = -1;
  const walk = (node: JSONContent): JSONContent => {
    if (!isText(node)) return node.content ? { ...node, content: node.content.map(walk) } : node;
    block += 1;
    const here = placed.filter((p) => p.block === block);
    if (!here.length) return node;
    const out: JSONContent[] = [];
    let at = 0;
    for (const child of node.content ?? []) {
      if (child.type !== "text" || !child.text) { out.push(child); continue; }
      const end = at + child.text.length;
      const cuts = [...new Set([at, end, ...here.flatMap((p) => [p.from, p.to]).filter((c) => c > at && c < end)])].sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 1) {
        const [from, to] = [cuts[i], cuts[i + 1]];
        const over = here.filter((p) => p.from <= from && p.to >= to);
        const marks = over.length ? [{ type: "opinion", attrs: { open: over.some((p) => p.open) } }, ...(child.marks ?? [])] : child.marks;
        out.push({ ...child, text: child.text.slice(from - at, to - at), ...(marks ? { marks } : {}) });
        for (const p of here) if (p.to === to) out.push({ type: "opinionMark", attrs: { key: p.key, count: p.count, open: p.open } });
      }
      at = end;
    }
    return { ...node, content: out };
  };
  return walk(doc);
}

/** The words the person dragged, cut to the first paragraph they touch; null when there is nothing to choose. */
export function pickedSpot(body: HTMLElement, range: Range): Spot | null {
  const blocks = [...body.querySelectorAll<HTMLElement>("[data-text]")];
  for (const [block, el] of blocks.entries()) {
    if (!range.intersectsNode(el)) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = "";
    let from = -1;
    let to = -1;
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      const base = text.length;
      text += n.data;
      if (!range.intersectsNode(n)) continue;
      const a = n === range.startContainer ? range.startOffset : 0;
      const b = n === range.endContainer ? range.endOffset : n.data.length;
      if (b <= a) continue;
      if (from < 0) from = base + a;
      to = base + b;
    }
    if (from < 0) continue;
    while (from < to && /\s/.test(text[from])) from += 1;
    while (to > from && /\s/.test(text[to - 1])) to -= 1;
    if (to > from) return { block, from, to };
  }
  return null;
}
