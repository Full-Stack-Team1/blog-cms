// The opinion box over the post: the sentence, its opinions, and the form. Esc, ✕ or a click outside closes it; a click outside
// does nothing while there is unsent text, so a slip does not lose it.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import type { OpinionThread } from "@/utils/post-opinions";
import { icon } from "@/ui/theme";
import { OpinionForm, OpinionThreads, type OpinionActions } from "./opinion-threads";

export function OpinionBox({ at, quote, threads, writing, paused, loginHref, actions, onWrite, onClose }: {
  at: { top: number; left: number }; quote: string; threads: OpinionThread[]; /** Opened with [의견 달기]: the form gets the focus. */ writing: boolean; /** The 신고 dialog is open over the box: Esc and clicks belong to it. */ paused: boolean; loginHref?: string; actions: OpinionActions;
  onWrite: (text: string) => Promise<string | null>; onClose: (focus?: boolean) => void;
}) {
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(at.left);
  const closeRef = useRef(onClose);
  const pausedRef = useRef(paused);
  useEffect(() => { closeRef.current = onClose; pausedRef.current = paused; });
  // Keep the whole box inside the text column, whatever its width on this screen.
  useLayoutEffect(() => {
    const room = (box.current?.parentElement?.clientWidth ?? 0) - (box.current?.offsetWidth ?? 0);
    setLeft(Math.max(0, Math.min(at.left, room)));
  }, [at]);
  useEffect(() => {
    // Focused once its place is set, without moving the page.
    (box.current?.querySelector<HTMLElement>("[data-first]") ?? box.current)?.focus({ preventScroll: true });
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  // A new opinion goes to the end of the list: show it there.
  const count = useRef(threads.length);
  useEffect(() => {
    if (threads.length > count.current) list.current?.scrollTo?.({ top: list.current.scrollHeight });
    count.current = threads.length;
  }, [threads.length]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const to = e.target as HTMLElement;
      if (pausedRef.current || box.current?.contains(to) || to.closest?.("[data-op-key]")) return;
      if ([...(box.current?.querySelectorAll("textarea") ?? [])].some((t) => t.value.trim())) return;
      closeRef.current(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  return (
    <section ref={box} className="bl-op-box" role="dialog" aria-label="문장 의견" tabIndex={-1} style={{ top: at.top, left }}
      onKeyDown={(e) => { if (e.key === "Escape" && !paused && !e.nativeEvent.isComposing) { e.stopPropagation(); onClose(); } }}>
      <header>
        <q>{quote}</q>
        <button type="button" className="bl-icon-button" aria-label="의견 닫기" onClick={() => onClose()}><X size={icon.md} aria-hidden /></button>
      </header>
      <div ref={list} className="bl-op-scroll"><OpinionThreads threads={threads} actions={actions} /></div>
      {actions.canWrite
        ? <OpinionForm label="의견" first={writing} onSend={onWrite} />
        : <p className="bl-op-note">{loginHref ? <><Link to={loginHref}>로그인</Link>하면 의견을 남길 수 있어요.</> : "이 글에는 의견을 남길 수 없어요."}</p>}
    </section>
  );
}
