// 글쓰기 단축키 (팀장 2026-12-16): Ctrl+Z 실행 취소, Ctrl+Y·Ctrl+Shift+Z 다시 실행, Delete·Backspace 고른 사진·표·인용구 등 지우기.
import { useEffect, useRef } from "react";
import type { PostEditorState } from "@/hooks/use-post-editor";

/** Places that take typing. */
export const TYPING = '[contenteditable="true"], textarea, input, select';
const typingAt = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>(TYPING) : null);

export function useEditorKeys(s: PostEditorState) {
  const latest = useRef(s);
  latest.current = s;
  useEffect(() => {
    const run = (step: () => boolean) => {
      if (!step()) return;
      // The box being typed in may be gone: go on typing where that step was.
      setTimeout(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        const id = latest.current.selected;
        if (id) document.querySelector<HTMLElement>(`[data-block="${CSS.escape(id)}"].is-text [contenteditable]`)?.focus({ preventScroll: true });
      }, 0);
    };
    const onKey = (e: KeyboardEvent) => {
      const now = latest.current;
      if (now.popup || now.published) return; // the windows have their own boxes and undo
      const typing = typingAt(e.target);
      if (typing && (!typing.closest(".pe-canvas") || typing.closest(".pl-dir"))) return; // link and search boxes
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        // By key position: with 한글 on, e.key is not "z".
        const undo = e.code === "KeyZ" && !e.shiftKey;
        const redo = e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey);
        if (!undo && !redo) return;
        e.preventDefault();
        e.stopPropagation(); // TipTap's own undo knows only its box
        const step = undo ? now.undo : now.redo;
        if (!e.isComposing) { run(step); return; }
        // A 한글 letter still being put together is finished first, so it is part of what is undone.
        (document.activeElement as HTMLElement | null)?.blur();
        setTimeout(() => run(() => (undo ? latest.current.undo() : latest.current.redo())), 0);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !typing && !now.menu && now.current && now.current.type !== "text") {
        e.preventDefault();
        now.remove(now.current.id);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}
