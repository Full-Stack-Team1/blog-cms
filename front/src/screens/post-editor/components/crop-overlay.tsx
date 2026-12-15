// 자르기 범위 (사진 편집기): 밝은 영역만 남는다. 모서리·상하좌우 테두리 8곳을 끌어 크기를, 안쪽을 끌어 자리를 정한다.
// 범위는 사진에 대한 0–1 비율이다. 비율(16:9 등)을 고르면 모서리 4곳만 나오고 그 비율을 지킨다.
import { useRef, type PointerEvent } from "react";
import { dragCrop, type CropHandle, type CropRect } from "@/utils/photo-edit";

const HANDLES: CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HANDLE_NAMES: Record<CropHandle, string> = {
  nw: "왼쪽 위", n: "위", ne: "오른쪽 위", e: "오른쪽", se: "오른쪽 아래", s: "아래", sw: "왼쪽 아래", w: "왼쪽", move: "자리",
};

/** aspect: the box's width ÷ height in fractions when a ratio is fixed, else null. */
export function CropOverlay({ rect, aspect, label, onDrag, onDone }: {
  rect: CropRect; aspect: number | null; label: string; onDrag: (rect: CropRect) => void; onDone: (rect: CropRect) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: CropHandle; pointerId: number; start: CropRect; x: number; y: number; now: CropRect } | null>(null);
  const down = (handle: CropHandle) => (e: PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, pointerId: e.pointerId, start: rect, x: e.clientX, y: e.clientY, now: rect };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const b = box.current?.getBoundingClientRect();
    if (!d || d.pointerId !== e.pointerId || !b?.width || !b.height) return;
    d.now = dragCrop(d.start, d.handle, (e.clientX - d.x) / b.width, (e.clientY - d.y) / b.height, aspect);
    onDrag(d.now);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d) onDone(d.now);
  };
  const pct = (v: number) => `${v * 100}%`;
  return (
    <div className="pe-crop" ref={box}>
      <div className="pe-crop-box" role="group" aria-label={`자르기 범위 ${label}`} style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
        onPointerDown={down("move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {HANDLES.filter((h) => aspect === null || h.length === 2).map((h) => (
          <button key={h} type="button" className={`pe-crop-handle is-${h}`} aria-label={`${HANDLE_NAMES[h]} 자르기 범위 조절`}
            onPointerDown={down(h)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        ))}
      </div>
    </div>
  );
}
