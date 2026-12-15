// 사진 편집 저장 (3-2, #347): what the editor's ten tools chose, drawn onto a canvas as a new picture.
// 크기 · 자르기(+ 회전 · 좌우 반전) · 필터(흑백 · 세피아) · 보정(밝기 · 대비 · 채도) · 액자 · 서명 · 모자이크 · 텍스트 · 스티커 all
// end up in the saved photo. Rotate, flip, contrast and saturation follow vscodereader/Diary-Project's photo editor.
// Places (모자이크 boxes, 텍스트, 스티커) are kept as 0–1 fractions of the picture after 자르기, so they stay put at any size.

import { photoColor as P } from "@/ui/theme";

export type Spot = { x: number; y: number };
export type MosaicBox = { x: number; y: number; w: number; h: number; round: boolean };
export type PhotoText = Spot & { text: string; style: number };
export type PhotoSticker = Spot & { emoji: string };

/** What 자르기 keeps, as 0–1 fractions of the turned picture. */
export type CropRect = { x: number; y: number; w: number; h: number };
export type CropHandle = "e" | "n" | "ne" | "nw" | "s" | "se" | "sw" | "w" | "move";

export type PhotoEdit = {
  width: number | null;
  ratio: string;
  /** The area picked by dragging; null = the centre of the ratio (the whole picture for 원본). */
  crop: CropRect | null;
  /** 0 · 90 · 180 · 270, clockwise. */
  rotate: number;
  flip: boolean;
  brightness: number;
  contrast: number;
  saturation: number;
  gray: number;
  sepia: number;
  /** An index into FRAMES (post-editor-config); 0 = 적용 안함. */
  frame: number;
  sign: { kind: "없음" | "텍스트" | "날짜"; text: string };
  /** Size of a mosaic cell, as a fraction of the picture's longer side. */
  mosaic: number;
  mosaics: MosaicBox[];
  texts: PhotoText[];
  stickers: PhotoSticker[];
};

export const NO_EDIT: PhotoEdit = {
  width: null, ratio: "원본", crop: null, rotate: 0, flip: false, brightness: 100, contrast: 100, saturation: 100, gray: 0, sepia: 0,
  frame: 0, sign: { kind: "없음", text: "" }, mosaic: 0.03, mosaics: [], texts: [], stickers: [],
};

/** Anything chosen that changes the picture (the mosaic cell size alone does not). */
export const isEdited = (e: PhotoEdit) =>
  e.width !== null || /^\d+:\d+$/.test(e.ratio) || e.crop !== null || e.rotate !== 0 || e.flip || e.brightness !== 100 || e.contrast !== 100 ||
  e.saturation !== 100 || e.gray !== 0 || e.sepia !== 0 || e.frame !== 0 || (e.sign.kind !== "없음" && signText(e) !== "") ||
  e.mosaics.length > 0 || e.texts.some((t) => t.text.trim() !== "") || e.stickers.length > 0;

/** The CSS filter the canvas draws with. 낡은 액자 adds a little sepia of its own. */
export const editFilter = (e: PhotoEdit) =>
  `brightness(${e.brightness}%) contrast(${e.contrast}%) saturate(${e.saturation}%) grayscale(${e.gray}%) sepia(${Math.min(100, e.sepia + (e.frame === OLD_FRAME ? 35 : 0))}%)`;

/** The next quarter turn clockwise. */
export const rotateRight = (deg: number) => (deg + 90) % 360;

/** The picture's size after the turn. */
export const turnedSize = (w: number, h: number, rotate: number) => (rotate % 180 === 0 ? { w, h } : { w: h, h: w });

/** The centred area a ratio such as "4:3" keeps of a w × h picture (the whole picture for 원본 · 자유). */
export function cropBox(w: number, h: number, ratio: string): { x: number; y: number; w: number; h: number } {
  const m = /^(\d+):(\d+)$/.exec(ratio);
  if (!m) return { x: 0, y: 0, w, h };
  const want = Number(m[1]) / Number(m[2]);
  if (w / h > want) { const cw = Math.round(h * want); return { x: Math.round((w - cw) / 2), y: 0, w: cw, h }; }
  const ch = Math.round(w / want);
  return { x: 0, y: Math.round((h - ch) / 2), w, h: ch };
}

/** The area kept, in pixels: the dragged one, else the ratio's centre. */
export function keptBox(w: number, h: number, e: Pick<PhotoEdit, "ratio" | "crop">) {
  if (!e.crop) return cropBox(w, h, e.ratio);
  const x = Math.round(e.crop.x * w), y = Math.round(e.crop.y * h);
  return { x, y, w: Math.max(1, Math.min(w - x, Math.round(e.crop.w * w))), h: Math.max(1, Math.min(h - y, Math.round(e.crop.h * h))) };
}

/** The smallest side 자르기 leaves, as a fraction of the picture. */
export const CROP_MIN = 0.05;
const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The crop area after dragging a handle by dx, dy (fractions of the picture). "move" keeps the size. With an aspect
 * (width ÷ height, in fractions) the corner opposite the handle stays and the ratio is kept.
 */
export function dragCrop(start: CropRect, handle: CropHandle, dx: number, dy: number, aspect: number | null): CropRect {
  if (handle === "move") return { ...start, x: within(start.x + dx, 0, 1 - start.w), y: within(start.y + dy, 0, 1 - start.h) };
  const right = start.x + start.w, bottom = start.y + start.h;
  const west = handle.includes("w"), north = handle.includes("n");
  if (aspect !== null) {
    const roomW = west ? right : 1 - start.x, roomH = north ? bottom : 1 - start.y;
    const byX = start.w + (west ? -dx : dx), byY = (start.h + (north ? -dy : dy)) * aspect;
    const want = Math.abs(byX - start.w) >= Math.abs(byY - start.w) ? byX : byY;
    const max = Math.min(roomW, roomH * aspect);
    const w = within(want, Math.min(max, Math.max(CROP_MIN, CROP_MIN * aspect)), max);
    const h = w / aspect;
    return { x: west ? right - w : start.x, y: north ? bottom - h : start.y, w, h };
  }
  let { x, y, w, h } = start;
  if (west) { x = within(x + dx, 0, right - CROP_MIN); w = right - x; }
  else if (handle.includes("e")) w = within(w + dx, CROP_MIN, 1 - x);
  if (north) { y = within(y + dy, 0, bottom - CROP_MIN); h = bottom - y; }
  else if (handle.includes("s")) h = within(h + dy, CROP_MIN, 1 - y);
  return { x, y, w, h };
}

/** 오른쪽으로 90°: the crop area and its ratio turn with the picture. */
export function turnRight(e: PhotoEdit): Partial<PhotoEdit> {
  const rotate = rotateRight(e.rotate);
  if (!e.crop) return { rotate };
  const m = /^(\d+):(\d+)$/.exec(e.ratio);
  return { rotate, ratio: m ? `${m[2]}:${m[1]}` : e.ratio, crop: { x: 1 - e.crop.y - e.crop.h, y: e.crop.x, w: e.crop.h, h: e.crop.w } };
}
/** 좌우 반전: the crop area mirrors with the picture. A turned picture is mirrored before the turn, so up and down swap. */
export function mirrored(e: PhotoEdit): Partial<PhotoEdit> {
  if (!e.crop) return { flip: !e.flip };
  const { x, y, w, h } = e.crop;
  return { flip: !e.flip, crop: e.rotate % 180 === 0 ? { x: 1 - x - w, y, w, h } : { x, y: 1 - y - h, w, h } };
}

/** 글 속 사진 크기: the handles on a photo and the smallest width they leave. */
export type ResizeHandle = "e" | "ne" | "nw" | "se" | "sw" | "w";
export const PHOTO_MIN_WIDTH = 50;
/** The width after dragging a handle; a corner follows whichever direction moved more, and the ratio is kept. */
export function resizedWidth(handle: ResizeHandle, w: number, h: number, dx: number, dy: number, min: number, max: number): number {
  const byX = handle.includes("w") ? -dx : dx;
  const byY = handle.length === 2 ? (handle.includes("n") ? -dy : dy) * (w / h) : 0;
  return Math.round(within(w + (Math.abs(byX) >= Math.abs(byY) ? byX : byY), Math.min(min, max), max));
}

// 액자 (FRAMES order): 적용 안함, 하얀, 검은, 둥근, 투명 모서리, 낡은, 종이.
const ROUND_FRAME = 3;
const SOFT_FRAME = 4;
const OLD_FRAME = 5;
const PAPER_FRAME = 6;
/** Border colour and width (fraction of the shorter side) per frame; 둥근 · 투명 모서리 draw no border. */
const FRAME_BORDER: Record<number, { color: string; width: number; bottom?: number }> = {
  1: { color: P.white, width: 0.04 },
  2: { color: P.ink, width: 0.04 },
  [OLD_FRAME]: { color: P.oldFrame, width: 0.05 },
  [PAPER_FRAME]: { color: P.paper, width: 0.05, bottom: 0.16 },
};

/** The padding a frame adds around the picture, in pixels. */
export function framePad(w: number, h: number, frame: number) {
  const b = FRAME_BORDER[frame];
  if (!b) return { top: 0, side: 0, bottom: 0 };
  const side = Math.round(Math.min(w, h) * b.width);
  return { top: side, side, bottom: b.bottom ? Math.round(Math.min(w, h) * b.bottom) : side };
}

/** The 12 글자 꾸밈 samples: colour, outline or box behind, weight. */
export const TEXT_STYLES: { color: string; stroke?: string; box?: string; bold: boolean }[] = [
  { color: P.white, stroke: P.black, bold: true },
  { color: P.black, stroke: P.white, bold: true },
  { color: P.white, box: P.shade, bold: false },
  { color: P.black, box: P.veil, bold: false },
  { color: P.yellow, stroke: P.black, bold: true },
  { color: P.coral, stroke: P.white, bold: true },
  { color: P.green, stroke: P.white, bold: true },
  { color: P.blue, stroke: P.white, bold: true },
  { color: P.white, box: P.pink, bold: true },
  { color: P.white, box: P.leaf, bold: true },
  { color: P.gray, bold: false },
  { color: P.white, bold: false },
];

export const STICKERS: Record<string, string[]> = {
  감정: ["😀", "😍", "😂", "😢", "😡", "😎", "🥰", "🤔"],
  꾸미기: ["⭐", "✨", "❤️", "🌸", "🎀", "👑", "🔥", "💯"],
  기념일: ["🎂", "🎉", "🎁", "💐", "🎈", "🥂", "💍", "🎓"],
  시즈널: ["🌷", "☀️", "🍁", "⛄", "🎄", "🌊", "🍉", "🌙"],
};

const pad2 = (n: number) => String(n).padStart(2, "0");
/** What the 서명 writes: the typed text, or today's date. */
export function signText(e: PhotoEdit, now = new Date()) {
  if (e.sign.kind === "날짜") return `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
  return e.sign.kind === "텍스트" ? e.sign.text.trim() : "";
}

/** A box dragged from a to b (0–1 fractions), whichever way it was dragged. */
export function boxBetween(a: Spot, b: Spot, round: boolean): MosaicBox {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const x1 = clamp(Math.min(a.x, b.x)), y1 = clamp(Math.min(a.y, b.y));
  return { x: x1, y: y1, w: clamp(Math.max(a.x, b.x)) - x1, h: clamp(Math.max(a.y, b.y)) - y1, round };
}

/** Where the picture (without the frame) sits on a canvas of the full drawn size: for turning a click into a 0–1 spot. */
export function pictureArea(w: number, h: number, frame: number) {
  const p = framePad(w, h, frame);
  return { x: p.side, y: p.top, w, h, totalW: w + p.side * 2, totalH: h + p.top + p.bottom };
}

/** The picture's size after 회전 · 자르기 · 크기, before the frame. */
export function editedSize(imgW: number, imgH: number, e: PhotoEdit) {
  const t = turnedSize(imgW, imgH, e.rotate);
  const box = keptBox(t.w, t.h, e);
  const scale = e.width && e.width < box.w ? e.width / box.w : 1;
  return { w: Math.max(1, Math.round(box.w * scale)), h: Math.max(1, Math.round(box.h * scale)), box, turned: t };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the picture with every edit at `scale` (1 = full size; the stage draws smaller). */
export function drawEdit(img: HTMLImageElement, e: PhotoEdit, scale = 1): HTMLCanvasElement {
  const size = editedSize(img.naturalWidth, img.naturalHeight, e);
  const w = Math.max(1, Math.round(size.w * scale));
  const h = Math.max(1, Math.round(size.h * scale));
  // 1. Turn and mirror the whole picture.
  const turned = document.createElement("canvas");
  turned.width = size.turned.w;
  turned.height = size.turned.h;
  const t = turned.getContext("2d");
  if (!t) throw new Error("canvas");
  t.translate(turned.width / 2, turned.height / 2);
  t.rotate((e.rotate * Math.PI) / 180);
  if (e.flip) t.scale(-1, 1);
  t.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  // 2. Crop, resize and filter onto the picture canvas.
  const pic = document.createElement("canvas");
  pic.width = w;
  pic.height = h;
  const p = pic.getContext("2d");
  if (!p) throw new Error("canvas");
  p.filter = editFilter(e);
  p.drawImage(turned, size.box.x, size.box.y, size.box.w, size.box.h, 0, 0, w, h);
  p.filter = "none";
  // 3. Mosaic: draw each box small, then back up without smoothing.
  const cell = Math.max(2, Math.round(Math.max(w, h) * e.mosaic));
  for (const m of e.mosaics) {
    const bx = Math.round(m.x * w), by = Math.round(m.y * h), bw = Math.max(1, Math.round(m.w * w)), bh = Math.max(1, Math.round(m.h * h));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.ceil(bw / cell));
    small.height = Math.max(1, Math.ceil(bh / cell));
    small.getContext("2d")?.drawImage(pic, bx, by, bw, bh, 0, 0, small.width, small.height);
    p.save();
    if (m.round) { p.beginPath(); p.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); p.clip(); }
    p.imageSmoothingEnabled = false;
    p.drawImage(small, 0, 0, small.width, small.height, bx, by, bw, bh);
    p.restore();
  }
  // 4. Text and stickers.
  const unit = Math.min(w, h);
  for (const tx of e.texts) {
    const text = tx.text.trim();
    if (!text) continue;
    const st = TEXT_STYLES[tx.style] ?? TEXT_STYLES[0];
    const fs = Math.max(10, Math.round(unit * 0.08));
    p.font = `${st.bold ? "700" : "400"} ${fs}px sans-serif`;
    p.textAlign = "center";
    p.textBaseline = "middle";
    const x = tx.x * w, y = tx.y * h;
    if (st.box) {
      const tw = p.measureText(text).width;
      p.fillStyle = st.box;
      p.fillRect(x - tw / 2 - fs * 0.3, y - fs * 0.65, tw + fs * 0.6, fs * 1.3);
    }
    if (st.stroke) { p.lineWidth = Math.max(2, fs * 0.12); p.strokeStyle = st.stroke; p.lineJoin = "round"; p.strokeText(text, x, y); }
    p.fillStyle = st.color;
    p.fillText(text, x, y);
  }
  for (const s of e.stickers) {
    p.font = `${Math.max(12, Math.round(unit * 0.14))}px sans-serif`;
    p.textAlign = "center";
    p.textBaseline = "middle";
    p.fillText(s.emoji, s.x * w, s.y * h);
  }
  // 5. 서명: bottom right, white with a dark outline so it reads on any picture.
  const sign = signText(e);
  if (sign) {
    const fs = Math.max(10, Math.round(unit * 0.045));
    p.font = `600 ${fs}px sans-serif`;
    p.textAlign = "right";
    p.textBaseline = "bottom";
    p.lineWidth = Math.max(2, fs * 0.15);
    p.strokeStyle = P.shade;
    p.strokeText(sign, w - fs * 0.6, h - fs * 0.5);
    p.fillStyle = P.white;
    p.fillText(sign, w - fs * 0.6, h - fs * 0.5);
  }
  // 6. 액자. The saved photo is a JPEG, so corners and edges fade to white rather than to see-through.
  const area = pictureArea(w, h, e.frame);
  const out = document.createElement("canvas");
  out.width = area.totalW;
  out.height = area.totalH;
  const o = out.getContext("2d");
  if (!o) throw new Error("canvas");
  const border = FRAME_BORDER[e.frame];
  o.fillStyle = border?.color ?? P.white;
  o.fillRect(0, 0, out.width, out.height);
  if (e.frame === ROUND_FRAME) {
    o.save();
    roundRect(o, 0, 0, w, h, unit * 0.08);
    o.clip();
    o.drawImage(pic, 0, 0);
    o.restore();
  } else {
    o.drawImage(pic, area.x, area.y);
  }
  if (e.frame === SOFT_FRAME) {
    const g = o.createRadialGradient(w / 2, h / 2, unit * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    g.addColorStop(0, P.clear);
    g.addColorStop(1, P.white);
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
  }
  if (e.frame === OLD_FRAME) {
    o.strokeStyle = P.oldLine;
    o.lineWidth = Math.max(1, area.x * 0.15);
    o.strokeRect(area.x, area.y, w, h);
  }
  return out;
}

/** Draws the picture with the edit and gives it back as a JPEG file. */
export async function renderEdit(src: string, edit: PhotoEdit, name: string): Promise<File> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  const canvas = drawEdit(img, edit, 1);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
  if (!blob) throw new Error("toBlob");
  return new File([blob], name.replace(/\.[^.]+$/, "") + "-edit.jpg", { type: "image/jpeg" });
}
