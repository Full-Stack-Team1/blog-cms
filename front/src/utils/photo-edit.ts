// 사진 편집 저장 (3-2, #347): what the 크기 · 자르기 · 필터 · 보정 panels chose, drawn onto a canvas as a new picture.
// The other tools (액자 · 서명 · 모자이크 · 텍스트 · 스티커 · 클립) only show their panels for now.

export type PhotoEdit = { width: number | null; ratio: string; brightness: number; gray: number };
export const NO_EDIT: PhotoEdit = { width: null, ratio: "원본", brightness: 100, gray: 0 };
export const isEdited = (e: PhotoEdit) => e.width !== null || /^\d+:\d+$/.test(e.ratio) || e.brightness !== 100 || e.gray !== 0;
/** The CSS filter the stage shows, the same one the canvas draws with. */
export const editFilter = (e: PhotoEdit) => `brightness(${e.brightness}%) grayscale(${e.gray}%)`;

/** The centred area a ratio such as "4:3" keeps of a w × h picture (the whole picture for 원본 · 자유). */
export function cropBox(w: number, h: number, ratio: string): { x: number; y: number; w: number; h: number } {
  const m = /^(\d+):(\d+)$/.exec(ratio);
  if (!m) return { x: 0, y: 0, w, h };
  const want = Number(m[1]) / Number(m[2]);
  if (w / h > want) { const cw = Math.round(h * want); return { x: Math.round((w - cw) / 2), y: 0, w: cw, h }; }
  const ch = Math.round(w / want);
  return { x: 0, y: Math.round((h - ch) / 2), w, h: ch };
}

/** Draws the picture with the edit and gives it back as a JPEG file. */
export async function renderEdit(src: string, edit: PhotoEdit, name: string): Promise<File> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const box = cropBox(img.naturalWidth, img.naturalHeight, edit.ratio);
  const scale = edit.width && edit.width < box.w ? edit.width / box.w : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.w * scale));
  canvas.height = Math.max(1, Math.round(box.h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.filter = editFilter(edit);
  ctx.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
  if (!blob) throw new Error("toBlob");
  return new File([blob], name.replace(/\.[^.]+$/, "") + "-edit.jpg", { type: "image/jpeg" });
}
