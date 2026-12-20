// 글 사진 크게 보기 (#608): a photo of a post opens over a dark screen, fitted to the window, with the post's other photos
// one step away. PhotoViewerArea wraps a post body; ZoomPhoto is each photo in it. Outside an area (editor preview, 휴지통,
// 수정 이력) ZoomPhoto is a plain picture, so only the reading screens open photos.
import { createContext, type ImgHTMLAttributes, type KeyboardEvent, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { icon } from "@/ui/theme";

/** first: the copy already on the page (a phone has the small one, #629), shown until src has arrived. */
type Photo = { src: string; first: string; alt: string; caption: string };
const OpenPhoto = createContext<((img: HTMLImageElement) => void) | null>(null);
/** A finger has to move this far sideways (and more sideways than up or down) to change the photo. */
const SWIPE_MIN = 40;

/** data-full: the address of the full size photo, when src is the small copy (#629). */
export function ZoomPhoto(props: ImgHTMLAttributes<HTMLImageElement> & { "data-full"?: string }) {
  const open = useContext(OpenPhoto);
  if (!open) return <img {...props} loading={props.loading} />;
  const key = (e: KeyboardEvent<HTMLImageElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    open(e.currentTarget);
  };
  return <img {...props} loading={props.loading} data-zoom="" role="button" tabIndex={0} aria-label={`${props.alt || "사진"} 크게 보기`} onClick={(e) => open(e.currentTarget)} onKeyDown={key} />;
}

/** The photo in its full size. While that is on its way the copy from the page stands in, so the screen is never empty. */
function FullPhoto({ photo }: { photo: Photo }) {
  const [src, setSrc] = useState(photo.first);
  useEffect(() => {
    if (photo.first === photo.src) return;
    const full = new Image();
    full.onload = () => setSrc(photo.src);
    full.src = photo.src;
    return () => { full.onload = null; };
  }, [photo]);
  return <img src={src} alt={photo.alt} loading="eager" onClick={(e) => e.stopPropagation()} />;
}

export function PhotoViewerArea({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLImageElement | null>(null);
  const [view, setView] = useState<{ photos: Photo[]; at: number } | null>(null);
  const open = useCallback((img: HTMLImageElement) => {
    // The order on the page is the order in the viewer, whatever kind of block each photo sits in.
    const all = [...(area.current?.querySelectorAll<HTMLImageElement>("img[data-zoom]") ?? [])];
    from.current = img;
    setView({ at: Math.max(0, all.indexOf(img)), photos: all.map((i) => ({ src: i.dataset.full ?? i.src, first: i.getAttribute("src") ?? i.src, alt: i.alt, caption: i.closest("figure")?.querySelector("figcaption")?.textContent ?? "" })) });
  }, []);
  const close = useCallback(() => {
    setView(null);
    from.current?.focus({ preventScroll: true });
  }, []);
  return (
    <OpenPhoto.Provider value={open}>
      <div ref={area} className="bl-photo-area">{children}</div>
      {view && <PhotoViewer photos={view.photos} at={view.at} onMove={(at) => setView({ ...view, at })} onClose={close} />}
    </OpenPhoto.Provider>
  );
}

function PhotoViewer({ photos, at, onMove, onClose }: { photos: Photo[]; at: number; onMove: (at: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[at];
  const many = photos.length > 1;
  const step = (by: number) => { const to = at + by; if (to >= 0 && to < photos.length) onMove(to); };

  useEffect(() => {
    box.current?.focus();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  // At either end the arrow that was pressed is switched off and the browser drops its focus; keys would then stop working.
  useEffect(() => {
    const now = document.activeElement;
    if (!box.current?.contains(now) || (now instanceof HTMLButtonElement && now.disabled)) box.current?.focus();
  }, [at]);

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Tab") {
      // Keep the focus inside while the rest of the page is covered.
      const stops = [...(box.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
      if (!stops.length) return;
      e.preventDefault();
      const now = stops.indexOf(document.activeElement as HTMLButtonElement);
      stops[(now + (e.shiftKey ? (now < 0 ? 0 : -1) : 1) + stops.length) % stops.length].focus();
    }
  };

  return (
    <div
      ref={box} className="bl-viewer" role="dialog" aria-modal="true" aria-label="사진 크게 보기" tabIndex={-1} onKeyDown={key} onClick={onClose}
      onTouchStart={(e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - start.y)) step(dx < 0 ? 1 : -1);
      }}
    >
      <div className="bl-viewer-head">
        <span aria-live="polite">{many ? `${at + 1} / ${photos.length}` : ""}</span>
        <button type="button" aria-label="닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>
      </div>
      <FullPhoto key={photo.src} photo={photo} />
      {photo.caption && <p onClick={(e) => e.stopPropagation()}>{photo.caption}</p>}
      {many && <button type="button" className="is-prev" aria-label="이전 사진" disabled={at === 0} onClick={(e) => { e.stopPropagation(); step(-1); }}><ChevronLeft size={icon.xl} aria-hidden /></button>}
      {many && <button type="button" className="is-next" aria-label="다음 사진" disabled={at === photos.length - 1} onClick={(e) => { e.stopPropagation(); step(1); }}><ChevronRight size={icon.xl} aria-hidden /></button>}
    </div>
  );
}
