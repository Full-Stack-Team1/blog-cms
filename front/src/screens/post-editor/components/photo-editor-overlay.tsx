// Photo editor "SmartEditor": covers the screen, top bar (cancel, done), 10 tools down the right,
// a panel per tool, and the image strip at the bottom (undo, redo, original, save).
// Every tool really changes the picture (3-2): 크기 · 자르기(drag the bright area, crop-overlay.tsx) · 회전(+ 좌우 반전) · 필터(흑백 · 세피아) · 보정(밝기 · 대비 · 채도) ·
// 액자 · 서명 · 모자이크(drag a box on the picture) · 텍스트 · 스티커(press the picture to put it there). The stage shows the
// result drawn on a canvas. [완료] draws it full size and, on the server, saves it as a new photo with editedFrom = the
// original (POST /api/media/images, #347); the block then shows the new photo.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  Brush, Crop, Frame, Grid2x2, Image as ImageIcon, PenTool, Redo2, RotateCcw, RotateCw, Save, Scaling, SlidersHorizontal, Smile, Type, Undo2, X,
} from "lucide-react";
import { icon, PHOTO_SAMPLE_STROKE } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { CROP_RATIOS, FRAMES, PHOTO_TOOLS, RESIZE_PRESETS, type Block } from "@/utils/post-editor-config";
import {
  boxBetween, drawEdit, editedSize, isEdited, keptBox, mirrored, NO_EDIT, PHOTO_MIN_WIDTH, pictureArea, renderEdit, STICKERS, TEXT_STYLES, turnedSize, turnRight,
  type CropRect, type PhotoEdit, type Spot,
} from "@/utils/photo-edit";
import { usesLocalAuth } from "@/utils/local-auth";
import { uploadEditedPhoto } from "@/utils/server-data";
import { CropOverlay } from "./crop-overlay";
import { ResizeDots } from "./resize-dots";

// 크기 is how wide the photo shows in the post (dots or the panel); the file keeps its pixels, so a small photo can grow back.
const MEDIA = "/api/media/";

const TOOL_ICONS = [Scaling, Crop, SlidersHorizontal, Brush, Frame, PenTool, Grid2x2, Type, Smile, RotateCw];
const SIGNS = ["없음", "텍스트", "날짜"] as const;
const STICKER_TABS = Object.keys(STICKERS);
/** Longest side of the stage picture, in canvas pixels (the saved photo keeps its full size). */
const STAGE_LONG_EDGE = 900;
/** Undo keeps this many steps. */
const HISTORY_MAX = 50;
/** 자유 starts a little inside the picture, so the area to drag is seen at once. */
const FREE_START: CropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
const isWhole = (c: CropRect) => c.w > 0.995 && c.h > 0.995;

export function PhotoEditorOverlay({ s }: { s: PostEditorState }) {
  const [tool, setTool] = useState(0);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [history, setHistory] = useState<{ list: PhotoEdit[]; at: number }>({ list: [NO_EDIT], at: 0 });
  const [saving, setSaving] = useState(false);
  const [textDraft, setTextDraft] = useState({ text: "", style: 0 });
  const [sticker, setSticker] = useState({ tab: STICKER_TABS[0], emoji: STICKERS[STICKER_TABS[0]][0] });
  const [round, setRound] = useState(false);
  const [drag, setDrag] = useState<{ from: Spot; to: Spot } | null>(null);
  /** The crop area while it is being dragged. */
  const [cropLive, setCropLive] = useState<CropRect | null>(null);
  /** The width while a 크기 dot is being dragged. */
  const [widthLive, setWidthLive] = useState<number | null>(null);
  const fit = useRef<HTMLDivElement>(null);
  const [shownSize, setShownSize] = useState({ w: 1, h: 1 });
  const stage = useRef<HTMLCanvasElement>(null);
  const area = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const edit = history.list[history.at];
  const toolName = PHOTO_TOOLS[tool];
  const cropping = toolName === "자르기";
  // 자르기: the area kept now, as fractions of the turned picture, and the fixed ratio (if any) in those fractions.
  const turned = img ? turnedSize(img.naturalWidth, img.naturalHeight, edit.rotate) : { w: 1, h: 1 };
  const kept = keptBox(turned.w, turned.h, edit);
  const cropRect: CropRect = cropLive ?? edit.crop ?? { x: kept.x / turned.w, y: kept.y / turned.h, w: kept.w / turned.w, h: kept.h / turned.h };
  const fixed = /^(\d+):(\d+)$/.exec(edit.ratio);
  const cropAspect = fixed ? (Number(fixed[1]) / Number(fixed[2])) * (turned.h / turned.w) : null;
  const photo = s.current?.type === "image" ? s.current : s.blocks.find((b) => b.type === "image");

  // 크기: widths in the post. column = the widest a photo can be there (read once; the editor is behind this screen).
  const [column] = useState(() => (photo && document.querySelector(`[data-block="${CSS.escape(photo.id)}"] .pe-image`)?.parentElement?.clientWidth) || 0);
  const sizing = toolName === "크기";
  const natural = Math.round(kept.w);
  const widest = column || Math.max(natural, photo?.width ?? 0);
  const widthNow = Math.min(widthLive ?? edit.width ?? photo?.width ?? natural, widest);

  const change = (patch: Partial<PhotoEdit>) =>
    setHistory((h) => {
      const next = { ...h.list[h.at], ...patch };
      const list = [...h.list.slice(0, h.at + 1), next].slice(-HISTORY_MAX);
      return { list, at: list.length - 1 };
    });
  const undo = () => setHistory((h) => ({ ...h, at: Math.max(0, h.at - 1) }));
  const redo = () => setHistory((h) => ({ ...h, at: Math.min(h.list.length - 1, h.at + 1) }));

  useEffect(() => {
    if (!photo?.src) return;
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => setImg(i);
    i.onerror = () => s.say("사진을 불러오지 못했어요.");
    i.src = photo.src;
    // only when the photo changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.src]);

  // The stage: the edit (plus the box being dragged) drawn small.
  useEffect(() => {
    const c = stage.current;
    if (!img || !c) return;
    // 자르기 shows the whole turned picture (colours only); the area to keep is drawn over it.
    const base: PhotoEdit = cropping ? { ...NO_EDIT, rotate: edit.rotate, flip: edit.flip, brightness: edit.brightness, contrast: edit.contrast, saturation: edit.saturation, gray: edit.gray, sepia: edit.sepia } : { ...edit, width: null };
    const full = editedSize(img.naturalWidth, img.naturalHeight, base);
    const scale = Math.min(1, STAGE_LONG_EDGE / Math.max(full.w, full.h));
    const shown = drag ? { ...base, mosaics: [...edit.mosaics, boxBetween(drag.from, drag.to, round)] } : base;
    const drawn = drawEdit(img, shown, scale);
    const a = pictureArea(Math.max(1, Math.round(full.w * scale)), Math.max(1, Math.round(full.h * scale)), base.frame);
    area.current = { x: a.x, y: a.y, w: a.w, h: a.h };
    c.width = drawn.width;
    c.height = drawn.height;
    c.getContext("2d")?.drawImage(drawn, 0, 0);
    setShownSize({ w: drawn.width, h: drawn.height });
  }, [img, edit, drag, round, cropping]);

  /** Where the pointer is on the picture, as 0–1 fractions. */
  const spotOf = (e: PointerEvent<HTMLCanvasElement>): Spot => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * e.currentTarget.width;
    const py = ((e.clientY - r.top) / r.height) * e.currentTarget.height;
    const a = area.current;
    return { x: Math.min(1, Math.max(0, (px - a.x) / a.w)), y: Math.min(1, Math.max(0, (py - a.y) / a.h)) };
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const at = spotOf(e);
    if (toolName === "모자이크") { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ from: at, to: at }); }
    if (toolName === "텍스트") {
      if (!textDraft.text.trim()) { s.say("넣을 글자를 먼저 써 주세요."); return; }
      change({ texts: [...edit.texts, { ...at, text: textDraft.text.trim(), style: textDraft.style }] });
    }
    if (toolName === "스티커") change({ stickers: [...edit.stickers, { ...at, emoji: sticker.emoji }] });
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => { if (drag) setDrag({ ...drag, to: spotOf(e) }); };
  const up = () => {
    if (!drag) return;
    const box = boxBetween(drag.from, drag.to, round);
    setDrag(null);
    if (box.w > 0.01 && box.h > 0.01) change({ mosaics: [...edit.mosaics, box] });
  };

  const range = (label: string, key: "brightness" | "contrast" | "saturation" | "gray" | "sepia", min: number, max: number) => (
    <label className="pe-photo-range">{label} {edit[key]}%
      <input type="range" min={min} max={max} value={edit[key]} aria-label={label} onChange={(e) => change({ [key]: Number(e.target.value) })} />
    </label>
  );
  const removeList = (items: { key: string; label: string }[], remove: (i: number) => void) =>
    items.length > 0 && (
      <ul className="pe-photo-items">
        {items.map((it, i) => <li key={it.key}><span>{it.label}</span><button type="button" aria-label={`${it.label} 빼기`} onClick={() => remove(i)}><X size={icon.sm} /></button></li>)}
      </ul>
    );
  const panel = () => {
    switch (toolName) {
      case "크기": return (
        <>
          <button type="button" className={`pe-photo-wide${widthNow === Math.min(natural, widest) ? " is-selected" : ""}`} disabled={!img} onClick={() => change({ width: Math.min(natural, widest) })}>{img ? `원본 ${img.naturalWidth} x ${img.naturalHeight}` : "원본"}</button>
          <div className="pe-photo-options">{RESIZE_PRESETS.map((w) => <button key={w} type="button" disabled={Number(w) > widest} className={widthNow === Number(w) ? "is-selected" : ""} onClick={() => change({ width: Number(w) })}>{w}</button>)}</div>
          {img && widest > PHOTO_MIN_WIDTH && <label className="pe-photo-range">너비 {widthNow}px<input type="range" min={PHOTO_MIN_WIDTH} max={widest} value={widthNow} aria-label="너비" onChange={(e) => change({ width: Number(e.target.value) })} /></label>}
          <p className="pe-photo-hint">사진의 점을 끌어도 돼요. 점선은 글의 전체 너비예요. 완료를 누르면 글에서도 이 너비로 보여요.</p>
        </>
      );
      case "자르기": return (
        <>
          <div className="pe-photo-options">{CROP_RATIOS.map((r) => <button key={r} type="button" className={edit.ratio === r ? "is-selected" : ""} onClick={() => change(r === "자유" ? { ratio: r, crop: edit.crop ?? (isWhole(cropRect) ? FREE_START : cropRect) } : { ratio: r, crop: null })}>{r}</button>)}</div>
          <p className="pe-photo-hint">밝은 영역만 남아요. 모서리나 테두리를 끌어 크기를, 안쪽을 끌어 자리를 정하세요.</p>
          <p className="pe-photo-hint" aria-live="polite">{Math.round(cropRect.w * turned.w)} x {Math.round(cropRect.h * turned.h)} px</p>
          <div className="pe-photo-actions"><button type="button" onClick={() => change({ ratio: "원본", crop: null })}>재설정</button></div>
        </>
      );
      case "필터": return <>{range("흑백", "gray", 0, 100)}{range("세피아", "sepia", 0, 100)}<div className="pe-photo-actions"><button type="button" onClick={() => change({ gray: 0, sepia: 0 })}>재설정</button></div></>;
      case "보정": return (
        <>
          {range("밝기", "brightness", 50, 150)}{range("대비", "contrast", 50, 150)}{range("채도", "saturation", 0, 200)}
          <div className="pe-photo-actions"><button type="button" onClick={() => change({ brightness: 100, contrast: 100, saturation: 100 })}>재설정</button></div>
        </>
      );
      case "액자": return <div className="pe-photo-options">{FRAMES.map((f, i) => <button key={f} type="button" className={edit.frame === i ? "is-selected" : ""} onClick={() => change({ frame: i })}>{f}</button>)}</div>;
      case "서명": return (
        <>
          <div className="pe-photo-options">{SIGNS.map((k) => <button key={k} type="button" className={edit.sign.kind === k ? "is-selected" : ""} onClick={() => change({ sign: { ...edit.sign, kind: k } })}>{k}</button>)}</div>
          {edit.sign.kind === "텍스트" && <input className="pe-photo-input" value={edit.sign.text} maxLength={30} placeholder="서명 글자" aria-label="서명 글자" onChange={(e) => change({ sign: { kind: "텍스트", text: e.target.value } })} />}
          <p className="pe-photo-hint">사진 오른쪽 아래에 들어가요.</p>
        </>
      );
      case "모자이크": return (
        <>
          <div className="pe-photo-options">
            <button type="button" className={!round ? "is-selected" : ""} onClick={() => setRound(false)}>사각</button>
            <button type="button" className={round ? "is-selected" : ""} onClick={() => setRound(true)}>원</button>
          </div>
          <label className="pe-photo-range">세기<input type="range" min={1} max={8} value={Math.round(edit.mosaic * 100)} aria-label="모자이크 세기" onChange={(e) => change({ mosaic: Number(e.target.value) / 100 })} /></label>
          <p className="pe-photo-hint">사진 위를 끌어서 가릴 곳을 고르세요.</p>
          {removeList(edit.mosaics.map((m, i) => ({ key: `${i}-${m.x}-${m.y}`, label: `${m.round ? "원" : "사각"} 모자이크 ${i + 1}` })), (i) => change({ mosaics: edit.mosaics.filter((_, j) => j !== i) }))}
        </>
      );
      case "텍스트": return (
        <>
          <input className="pe-photo-input" value={textDraft.text} maxLength={40} placeholder="넣을 글자" aria-label="넣을 글자" onChange={(e) => setTextDraft({ ...textDraft, text: e.target.value })} />
          <div className="pe-photo-grid">
            {TEXT_STYLES.map((st, i) => (
              <button key={i} type="button" aria-label={`글자 꾸밈 ${i + 1}`} className={textDraft.style === i ? "is-selected" : ""}
                style={{ color: st.color, background: st.box, WebkitTextStroke: st.stroke ? `${PHOTO_SAMPLE_STROKE}px ${st.stroke}` : undefined, fontWeight: st.bold ? 700 : 400 }}
                onClick={() => setTextDraft({ ...textDraft, style: i })}>가</button>
            ))}
          </div>
          <p className="pe-photo-hint">사진을 누르면 그 자리에 글자가 들어가요.</p>
          {removeList(edit.texts.map((t, i) => ({ key: `${i}-${t.text}`, label: t.text })), (i) => change({ texts: edit.texts.filter((_, j) => j !== i) }))}
        </>
      );
      case "스티커": return (
        <>
          <div className="pe-photo-options">{STICKER_TABS.map((t) => <button key={t} type="button" className={sticker.tab === t ? "is-selected" : ""} onClick={() => setSticker({ tab: t, emoji: STICKERS[t][0] })}>{t}</button>)}</div>
          <div className="pe-photo-stickers">{STICKERS[sticker.tab].map((em) => <button key={em} type="button" aria-label={`스티커 ${em}`} className={sticker.emoji === em ? "is-selected" : ""} onClick={() => setSticker({ ...sticker, emoji: em })}>{em}</button>)}</div>
          <p className="pe-photo-hint">사진을 누르면 그 자리에 붙어요.</p>
          {removeList(edit.stickers.map((st, i) => ({ key: `${i}-${st.emoji}`, label: `${st.emoji} 스티커` })), (i) => change({ stickers: edit.stickers.filter((_, j) => j !== i) }))}
        </>
      );
      default: return (
        <div className="pe-photo-options">
          <button type="button" onClick={() => change(turnRight(edit))}>오른쪽으로 90°</button>
          <button type="button" className={edit.flip ? "is-selected" : ""} aria-pressed={edit.flip} onClick={() => change(mirrored(edit))}>좌우 반전</button>
        </div>
      );
    }
  };
  // [완료]: nothing that changes the picture was chosen → just close. Otherwise draw it and save it as a new photo.
  const done = async () => {
    if (!photo?.src || !isEdited(edit)) { s.setPopup(null); return; }
    // 크기만 바꿨으면 사진은 그대로 두고 글에서 보이는 너비만 바꾼다.
    const picture: PhotoEdit = { ...edit, width: null };
    const free: Pick<Partial<Block>, "arrange"> = edit.width !== null && photo.arrange === "small" ? { arrange: "doc" } : {};
    if (!isEdited(picture)) {
      s.update(photo.id, { width: widthNow, height: Math.max(1, Math.round(widthNow * (shownSize.h / shownSize.w))), ...free });
      s.setPopup(null);
      return;
    }
    setSaving(true);
    try {
      // 크기를 골랐으면 글에서도 그 너비로, 전에 정한 너비가 있으면 그 너비에 새 비율로 보인다.
      const size = img ? editedSize(img.naturalWidth, img.naturalHeight, picture) : null;
      const out = size ? pictureArea(size.w, size.h, edit.frame) : null;
      const width = edit.width ?? photo.width;
      const shown = out && width ? { width, height: Math.max(1, Math.round(width * (out.totalH / out.totalW))), ...free } : {};
      const file = await renderEdit(photo.src, picture, photo.sub || "photo.jpg");
      if (usesLocalAuth() || !photo.src.startsWith(MEDIA)) {
        s.update(photo.id, { src: URL.createObjectURL(file), ...shown });
      } else {
        const r = await uploadEditedPhoto(file, photo.src.slice(MEDIA.length));
        if ("error" in r) { s.say(r.error); return; }
        s.update(photo.id, { src: `${MEDIA}${r.id}`, ...shown });
      }
      s.say("편집한 사진을 저장했어요.");
      s.setPopup(null);
    } catch {
      s.say("사진을 그리지 못했어요. 다른 사진으로 해 주세요.");
    } finally {
      setSaving(false);
    }
  };
  const placing = toolName === "모자이크" || toolName === "텍스트" || toolName === "스티커";
  return (
    <div className="pe-photo-editor" role="dialog" aria-modal aria-label="사진 편집">
      <div className="pe-photo-head">
        <strong>SmartEditor</strong>
        <span className="pe-grow" />
        <button type="button" onClick={() => s.setPopup(null)}>취소</button>
        <button type="button" className="is-primary" disabled={saving} onClick={() => void done()}>{saving ? "저장 중…" : "완료"}</button>
      </div>
      <div className="pe-photo-main">
        <div className="pe-photo-stage">
          {photo?.src
            ? (
              <>
              {sizing && img && <div className="pe-photo-fit is-full" style={{ "--pe-fit-w": `${widest}px`, "--pe-fit-ratio": shownSize.w / shownSize.h } as CSSProperties} aria-hidden />}
              <div ref={fit} className="pe-photo-fit" style={{ "--pe-fit-w": `${sizing ? widest : shownSize.w}px`, "--pe-fit-ratio": shownSize.w / shownSize.h, ...(sizing ? { "--pe-fit-scale": widthNow / widest } : {}) } as CSSProperties}>
                <canvas ref={stage} role="img" aria-label="편집 미리보기" className={placing ? "is-placing" : undefined}
                  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} />
                {cropping && img && <CropOverlay rect={cropRect} aspect={cropAspect} label={edit.ratio} onDrag={setCropLive}
                  onDone={(r) => { setCropLive(null); if (r !== cropRect || cropLive) change(isWhole(r) ? { ratio: "원본", crop: null } : { ratio: fixed ? edit.ratio : "자유", crop: r }); }} />}
                {sizing && img && (
                  // The picture stays centred, so a side moves half of what the width changes: gain is doubled.
                  <ResizeDots onLive={setWidthLive} onDone={(w) => change({ width: w })}
                    start={() => { const shown = fit.current?.getBoundingClientRect().width; return shown ? { w: widthNow, h: widthNow * (shownSize.h / shownSize.w), max: widest, gain: (2 * widthNow) / shown } : null; }} />
                )}
                {widthLive !== null && <span className="pe-image-size" aria-hidden>{widthLive}px</span>}
              </div>
              </>
            )
            : <ImageIcon size={icon.hero} aria-label="사진 없음" />}
        </div>
        <div className="pe-photo-panel"><b>{toolName}</b>{panel()}</div>
        <div className="pe-photo-tools" role="toolbar" aria-label="편집 도구">
          {PHOTO_TOOLS.map((t, i) => {
            const Icon = TOOL_ICONS[i];
            return <button key={t} type="button" aria-label={t} title={t} className={tool === i ? "is-selected" : ""} onClick={() => setTool(i)}><Icon size={icon.xl} aria-hidden /></button>;
          })}
        </div>
      </div>
      <div className="pe-photo-list">
        <span className="pe-photo-thumb">{photo?.src && <img loading="eager" src={photo.src} alt="" />}</span>
        <span className="pe-grow" />
        <span className="pe-photo-count">이미지 1 / 1 편집</span>
        <button type="button" aria-label="실행 취소" disabled={history.at === 0} onClick={undo}><Undo2 size={icon.md} /></button>
        <button type="button" aria-label="다시 실행" disabled={history.at === history.list.length - 1} onClick={redo}><Redo2 size={icon.md} /></button>
        <button type="button" aria-label="원본으로" disabled={!isEdited(edit)} onClick={() => change(NO_EDIT)}><RotateCcw size={icon.md} /></button>
        <span className="pe-grow" />
        <button type="button" aria-label="저장" disabled={saving || !isEdited(edit)} onClick={() => void done()}><Save size={icon.md} /></button>
      </div>
    </div>
  );
}
