// 사진 크기 조절 점 (모서리 4개와 좌우): 글 속 사진(image-block.tsx)과 사진 편집의 '크기'(photo-editor-overlay.tsx)가 같이 쓴다.
import { useRef, type PointerEvent } from "react";
import { PHOTO_MIN_WIDTH, resizedWidth, type ResizeHandle } from "@/utils/photo-edit";

const HANDLES: { key: ResizeHandle; name: string }[] = [
  { key: "nw", name: "왼쪽 위" }, { key: "ne", name: "오른쪽 위" }, { key: "e", name: "오른쪽" },
  { key: "se", name: "오른쪽 아래" }, { key: "sw", name: "왼쪽 아래" }, { key: "w", name: "왼쪽" },
];

/** The photo when a drag starts: its size and widest width in the post, and how many of those pixels one pointer pixel means. */
export type ResizeStart = { w: number; h: number; max: number; gain?: number };

export function ResizeDots({ start, onLive, onDone }: {
  start: () => ResizeStart | null;
  /** The width while dragging; null when the drag ended. */
  onLive: (width: number | null) => void;
  /** The chosen size; not called when the width did not change. */
  onDone: (width: number, height: number) => void;
}) {
  const drag = useRef<(ResizeStart & { handle: ResizeHandle; pointerId: number; x: number; y: number; now: number }) | null>(null);
  const down = (handle: ResizeHandle) => (e: PointerEvent<HTMLButtonElement>) => {
    const from = start();
    if (!from) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { ...from, handle, pointerId: e.pointerId, x: e.clientX, y: e.clientY, now: from.w };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const gain = d.gain ?? 1;
    d.now = resizedWidth(d.handle, d.w, d.h, (e.clientX - d.x) * gain, (e.clientY - d.y) * gain, PHOTO_MIN_WIDTH, d.max);
    onLive(d.now);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    onLive(null);
    if (d && d.now !== d.w) onDone(d.now, Math.max(1, Math.round(d.now * (d.h / d.w))));
  };
  return HANDLES.map((h) => (
    // draggable + preventDefault: the block itself is draggable (순서 바꾸기), so a handle must not start that drag.
    <button key={h.key} type="button" className={`pe-image-handle is-${h.key}`} aria-label={`${h.name} 사진 크기 조절`} draggable
      onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={(e) => e.stopPropagation()}
      onPointerDown={down(h.key)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
  ));
}
