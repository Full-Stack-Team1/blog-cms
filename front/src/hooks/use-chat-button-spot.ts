// 메시지 버튼을 끌어서 옮기기 (팀장 2026-12-16). 화면 오른쪽 절반 안에서만 움직이고 왼쪽으로는 넘어가지 않는다.
// 자리는 이 브라우저에 남아 다음에 열어도 그대로다. 버튼을 옮기면 대화 상자와 [맨 위로]도 버튼을 따라간다(자리는 styles/blog.css가 아래 CSS 변수로 읽는다).
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

/** 버튼 오른쪽 아래 모서리가 창의 오른쪽·아래에서 떨어진 거리. */
export type Spot = { right: number; bottom: number };
type Size = { width: number; height: number };

const KEY = "blog.chatButtonSpot";
/** 창 가장자리·버튼·상자 사이에 두는 틈. */
const GAP = 12;
/** 이만큼 움직이기 전에는 누른 것으로 본다. */
const DRAG_FROM = 6;

const between = (n: number, min: number, max: number) => Math.max(min, Math.min(n, Math.max(min, max)));

/** 버튼이 창 밖으로도, 화면 가운데 왼쪽으로도 나가지 않는 자리. */
export const keepRight = (s: Spot, view: Size, button: Size): Spot => ({
  right: between(s.right, GAP, view.width / 2 - button.width),
  bottom: between(s.bottom, GAP, view.height - button.height - GAP),
});

/** 대화 상자 자리: 버튼 위가 비면 위, 아니면 아래, 둘 다 좁으면 버튼 옆(오른쪽이 비면 오른쪽, 아니면 왼쪽). */
export function panelSpot(s: Spot, view: Size, button: Size, panel: Size): Spot {
  const right = between(s.right, GAP, view.width - panel.width - GAP);
  const above = s.bottom + button.height + GAP;
  if (above + panel.height + GAP <= view.height) return { right, bottom: above };
  const below = s.bottom - GAP - panel.height;
  if (below >= GAP) return { right, bottom: below };
  const beside = s.right - GAP - panel.width;
  return {
    right: beside >= GAP ? beside : between(s.right + button.width + GAP, GAP, view.width - panel.width - GAP),
    bottom: between(s.bottom, GAP, view.height - panel.height - GAP),
  };
}

function saved(): Spot | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Spot | null;
    return s && Number.isFinite(s.right) && Number.isFinite(s.bottom) ? { right: s.right, bottom: s.bottom } : null;
  } catch { return null; }
}

const VARS = ["--bl-chat-x", "--bl-chat-y", "--bl-chat-panel-x", "--bl-chat-panel-y", "--bl-chat-top-y"] as const;
const sizeOf = (el: HTMLElement): Size => ({ width: el.offsetWidth, height: el.offsetHeight });

export function useChatButtonSpot(open: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const spot = useRef<Spot | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; from: Spot; moved: boolean } | null>(null);
  /** 방금 끌어 옮겼으면 이어서 오는 click은 열기가 아니다. */
  const dragged = useRef(false);

  const place = (next: Spot) => {
    const b = button.current;
    if (!b) return;
    const root = document.documentElement, view = { width: root.clientWidth, height: window.innerHeight }, size = sizeOf(b);
    const s = keepRight(next, view, size);
    spot.current = next;
    const set = (name: (typeof VARS)[number], n: number) => root.style.setProperty(name, `${Math.round(n)}px`);
    set("--bl-chat-x", s.right); set("--bl-chat-y", s.bottom);
    const panel = document.getElementById("bl-chat-panel");
    if (panel) { const p = panelSpot(s, view, size, sizeOf(panel)); set("--bl-chat-panel-x", p.right); set("--bl-chat-panel-y", p.bottom); }
    // [맨 위로]는 버튼 위에, 위가 좁으면 버튼 아래에 둔다.
    const above = s.bottom + size.height + GAP;
    set("--bl-chat-top-y", above + size.height + GAP <= view.height ? above : s.bottom - GAP - size.height);
  };

  // 저장한 자리로 놓고, 창 크기가 바뀌거나 상자가 열릴 때 다시 맞춘다. 옮긴 적이 없으면 처음 자리(CSS) 그대로다.
  useEffect(() => {
    const fit = () => { if (spot.current) place(spot.current); };
    spot.current ??= saved();
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);
  useEffect(() => () => VARS.forEach((v) => document.documentElement.style.removeProperty(v)), []);

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    dragged.current = false;
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect(), root = document.documentElement;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { right: root.clientWidth - r.right, bottom: window.innerHeight - r.bottom }, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
    if (!d.moved) { d.moved = true; e.currentTarget.classList.add("is-dragging"); }
    const root = document.documentElement;
    place(keepRight({ right: d.from.right - dx, bottom: d.from.bottom - dy }, { width: root.clientWidth, height: window.innerHeight }, sizeOf(e.currentTarget)));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    e.currentTarget.classList.remove("is-dragging");
    if (!d.moved) return;
    dragged.current = e.type === "pointerup";
    try { localStorage.setItem(KEY, JSON.stringify(spot.current)); } catch { /* 저장이 막힌 브라우저: 이번 화면에서만 옮겨진다 */ }
  };
  /** click이 끌기의 끝이면 true(열고 닫지 않는다). */
  const wasDrag = () => { const was = dragged.current; dragged.current = false; return was; };

  return { button, wasDrag, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}
