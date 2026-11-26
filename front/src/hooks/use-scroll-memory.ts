// Page scroll per visit (history entry), kept only in this tab's memory (button_action.md "페이지 이동과 방문 기록별 스크롤 복원").
// A new visit (link, menu, search) starts at the top. Back/Forward returns to where that visit was left.
// BrowserRouter does neither by itself, and the browser's own restore runs before React has drawn the page.
import { useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Last scroll position of each visit, by the router's per-entry key: two visits to the same address keep their own. */
const positions = new Map<string, number>();
/** The visit on screen and whether its position is being restored (screens/blog-post reads it before jumping to #comments). */
let shown = { key: "", restored: false };
/** Pictures and lists can grow the page after it is drawn; a restore keeps the position this long unless the user moves first. */
const RESTORE_MS = 3000;
/** Any of these means the user is moving the page: stop holding the restored position. */
const USER_MOVES = ["wheel", "touchstart", "keydown", "mousedown"] as const;

/** True when the visit `key` came back with Back/Forward and its saved position was put back. */
export function restoredVisit(key: string) {
  return shown.key === key && shown.restored;
}

export function useScrollMemory() {
  const { key } = useLocation();
  const type = useNavigationType();

  useEffect(() => {
    if (!("scrollRestoration" in history)) return;
    const before = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => { history.scrollRestoration = before; };
  }, []);

  // Before paint, so the new page never shows at the old page's position.
  useLayoutEffect(() => {
    const saved = type === "POP" ? positions.get(key) : undefined;
    shown = { key, restored: saved !== undefined };
    let holding = saved !== undefined;
    const save = () => { if (!holding) positions.set(key, window.scrollY); };
    window.addEventListener("scroll", save, { passive: true });
    if (saved === undefined) {
      window.scrollTo(0, 0);
      positions.set(key, 0);
      return () => window.removeEventListener("scroll", save);
    }

    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (holding) window.scrollTo(0, saved); });
    const release = () => {
      if (!holding) return;
      holding = false;
      resized?.disconnect();
      clearTimeout(timer);
      for (const e of USER_MOVES) window.removeEventListener(e, release);
    };
    const timer = setTimeout(release, RESTORE_MS);
    for (const e of USER_MOVES) window.addEventListener(e, release, { passive: true });
    resized?.observe(document.body);
    window.scrollTo(0, saved);
    return () => {
      release();
      window.removeEventListener("scroll", save);
    };
  }, [key, type]);
}
