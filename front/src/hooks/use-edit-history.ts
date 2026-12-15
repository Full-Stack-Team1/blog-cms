// 글쓰기 실행 취소·다시 실행 (팀장 2026-12-16). One history for the whole post: typing in any box, added, deleted, moved and
// resized blocks. Typing without a pause in one box is one step.
import { useCallback, useEffect, useRef } from "react";
import type { JSONContent } from "@tiptap/core";
import type { Block } from "@/utils/post-editor-config";

export type Snapshot = { title: string; blocks: Block[]; cover: string | null; selected: string | null };
const STEPS_MAX = 200;
/** Typing in the same box within this time joins the last step. */
const GROUP_MS = 600;
const TYPED: ReadonlySet<string> = new Set(["text", "doc", "sub", "caption", "rows"]);

/** The 본문 box writes its first doc, and an empty line at the end, by itself: that is not a step of the writer. */
/** Only after a list, quote or code at the end: an empty line after a paragraph is the writer's Enter. */
const emptyLineAdded = (was: JSONContent[], is: JSONContent[]) =>
  is.length === was.length + 1 && was.at(-1)?.type !== "paragraph" && is.at(-1)?.type === "paragraph" && !is.at(-1)?.content
  && JSON.stringify(was) === JSON.stringify(is.slice(0, -1));
const tidied = (a: Block, b: Block) =>
  JSON.stringify({ ...a, doc: null, text: "" }) === JSON.stringify({ ...b, doc: null, text: "" })
  && a.text.trimEnd() === b.text.trimEnd() && (a.doc === undefined || emptyLineAdded(a.doc.content ?? [], b.doc?.content ?? []));

const same = (a: Block, b: Block) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What changed: null = nothing, "title" or a block id = typing there, "" = anything else (always its own step). */
export function changeKind(a: Snapshot, b: Snapshot): string | null {
  const blocks = a.blocks === b.blocks ? [] : b.blocks.filter((x, i) => !a.blocks[i] || !same(a.blocks[i], x));
  const reshaped = a.blocks.length !== b.blocks.length;
  if (!reshaped && blocks.length === 0 && a.cover === b.cover) return a.title === b.title ? null : "title";
  const [one] = blocks;
  if (reshaped || blocks.length !== 1 || a.title !== b.title || a.cover !== b.cover) return "";
  const old = a.blocks[b.blocks.indexOf(one)];
  if (old.id !== one.id) return "";
  if (tidied(old, one)) return null;
  const keys = [...new Set([...Object.keys(old), ...Object.keys(one)])] as (keyof Block)[];
  const typed = keys.every((k) => TYPED.has(k) || JSON.stringify(old[k]) === JSON.stringify(one[k]));
  // 굵게·목록 change doc but not the text: their own step.
  return typed && (old.text !== one.text || old.sub !== one.sub || old.caption !== one.caption || old.rows !== one.rows) ? one.id : "";
}

export function useEditHistory(now: Snapshot, restore: (to: Snapshot) => void) {
  const h = useRef({ past: [] as Snapshot[], future: [] as Snapshot[], present: now, kind: "", at: 0 });
  useEffect(() => {
    const s = h.current;
    if (s.present.title === now.title && s.present.blocks === now.blocks && s.present.cover === now.cover) {
      s.present = now; // only the selection moved
      return;
    }
    const kind = changeKind(s.present, now);
    if (kind !== null) {
      const joins = kind !== "" && kind === s.kind && Date.now() - s.at < GROUP_MS;
      if (!joins) s.past = [...s.past, s.present].slice(-STEPS_MAX);
      s.future = [];
      s.kind = kind;
      s.at = Date.now();
    }
    s.present = now;
  }, [now]);

  const go = useCallback((from: "past" | "future", to: "past" | "future"): boolean => {
    const s = h.current;
    const next = s[from].at(-1);
    if (!next) return false;
    s[from] = s[from].slice(0, -1);
    s[to] = [...s[to], s.present];
    s.present = next;
    s.kind = "";
    restore(next);
    return true;
  }, [restore]);
  /** A loaded post starts a new history: undo never goes back to what was there before it. */
  const reset = useCallback((to: Snapshot) => { h.current = { past: [], future: [], present: to, kind: "", at: 0 }; }, []);
  return { undo: useCallback(() => go("past", "future"), [go]), redo: useCallback(() => go("future", "past"), [go]), reset };
}
