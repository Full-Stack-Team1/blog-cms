// Keyboard rules for a window drawn over the page (bottom sheet, ⋯ / ⋮ action sheet, 신고 window, Dialog's sheet look).
// The browser's <dialog> (Dialog's modal look) does this itself; these windows are plain elements, so aria-modal alone
// would not move or keep focus. While one is open: focus moves inside, Tab and Shift+Tab stay inside, Esc closes only the
// top window, and closing gives focus back to the button that opened it (or the window below, or the page's <main>).
import { useEffect, useLayoutEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open windows, oldest first. Only the last one answers Esc and Tab. */
const layers: HTMLElement[] = [];

/** Tab stops inside a window, in order. A radio group is one stop: its checked radio, or the first one when none is. */
function tabStops(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => {
    if (!(n instanceof HTMLInputElement) || n.type !== "radio" || !n.name) return true;
    const group = [...root.querySelectorAll<HTMLInputElement>("input[type=radio]")].filter((r) => r.name === n.name);
    return n === (group.find((r) => r.checked) ?? group[0]);
  });
}

function focusIn(root: HTMLElement) {
  const first = tabStops(root)[0];
  if (first) return first.focus();
  if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
  root.focus();
}

export function useModalLayer<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    layers.push(root);
    focusIn(root);
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || layers[layers.length - 1] !== root) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== "Tab") return;
      const stops = tabStops(root);
      if (stops.length === 0) {
        e.preventDefault();
        return;
      }
      const at = stops.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && at <= 0) {
        e.preventDefault();
        stops[stops.length - 1].focus();
      } else if (!e.shiftKey && (at === -1 || at === stops.length - 1)) {
        e.preventDefault();
        stops[0].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      layers.splice(layers.indexOf(root), 1);
      // The opener can be gone (a reported post leaves the list): then the window below, then the page body.
      if (opener?.isConnected) return opener.focus();
      const below = layers[layers.length - 1];
      if (below) return focusIn(below);
      const main = document.querySelector<HTMLElement>("main");
      if (!main) return;
      if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
      main.focus();
    };
  }, []);
  return ref;
}
