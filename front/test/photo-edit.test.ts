import { describe, expect, it } from "vitest";
import {
  boxBetween, cropBox, dragCrop, editedSize, mirrored, resizedWidth, turnRight, editFilter, framePad, isEdited, NO_EDIT, pictureArea, rotateRight, signText, turnedSize,
} from "@/utils/photo-edit";

describe("photo edit (3-2)", () => {
  it("keeps the whole picture for 원본 and 자유", () => {
    expect(cropBox(400, 300, "원본")).toEqual({ x: 0, y: 0, w: 400, h: 300 });
    expect(cropBox(400, 300, "자유")).toEqual({ x: 0, y: 0, w: 400, h: 300 });
  });
  it("crops the centre to the ratio", () => {
    expect(cropBox(400, 300, "1:1")).toEqual({ x: 50, y: 0, w: 300, h: 300 });
    expect(cropBox(300, 400, "16:9")).toEqual({ x: 0, y: 116, w: 300, h: 169 });
  });
  it("knows when nothing changed and builds the filter", () => {
    expect(isEdited(NO_EDIT)).toBe(false);
    expect(isEdited({ ...NO_EDIT, brightness: 120 })).toBe(true);
    expect(isEdited({ ...NO_EDIT, mosaic: 0.05 })).toBe(false);
    expect(isEdited({ ...NO_EDIT, sign: { kind: "텍스트", text: "  " } })).toBe(false);
    expect(isEdited({ ...NO_EDIT, stickers: [{ x: 0.5, y: 0.5, emoji: "⭐" }] })).toBe(true);
    expect(editFilter({ ...NO_EDIT, gray: 40 })).toBe("brightness(100%) contrast(100%) saturate(100%) grayscale(40%) sepia(0%)");
    expect(editFilter({ ...NO_EDIT, frame: 5 })).toContain("sepia(35%)");
  });
  it("turns a quarter at a time and swaps the sides", () => {
    expect([0, 90, 180, 270].map(rotateRight)).toEqual([90, 180, 270, 0]);
    expect(turnedSize(400, 300, 90)).toEqual({ w: 300, h: 400 });
    expect(turnedSize(400, 300, 180)).toEqual({ w: 400, h: 300 });
  });
  it("turns, crops and resizes in that order", () => {
    const s = editedSize(400, 200, { ...NO_EDIT, rotate: 90, ratio: "1:1", width: 100 });
    expect(s.turned).toEqual({ w: 200, h: 400 });
    expect(s.box).toEqual({ x: 0, y: 100, w: 200, h: 200 });
    expect([s.w, s.h]).toEqual([100, 100]);
  });
  it("pads the picture for a frame", () => {
    expect(framePad(400, 300, 0)).toEqual({ top: 0, side: 0, bottom: 0 });
    expect(framePad(400, 300, 1)).toEqual({ top: 12, side: 12, bottom: 12 });
    expect(framePad(400, 300, 6).bottom).toBe(48);
    expect(pictureArea(400, 300, 2)).toEqual({ x: 12, y: 12, w: 400, h: 300, totalW: 424, totalH: 324 });
  });
  it("makes a box from a drag in any direction, kept inside the picture", () => {
    const b = boxBetween({ x: 0.8, y: 0.6 }, { x: 0.2, y: 1.4 }, true);
    expect([b.x, b.y, b.round]).toEqual([0.2, 0.6, true]);
    expect(b.w).toBeCloseTo(0.6);
    expect(b.h).toBeCloseTo(0.4);
  });
  it("writes the 서명", () => {
    expect(signText({ ...NO_EDIT, sign: { kind: "텍스트", text: " 성원 " } })).toBe("성원");
    expect(signText({ ...NO_EDIT, sign: { kind: "날짜", text: "" } }, new Date(2026, 11, 1))).toBe("2026.12.01");
    expect(signText(NO_EDIT)).toBe("");
  });
});

describe("자르기·크기 조절 (끌기)", () => {
  const start = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
  it("끈 범위만 남긴다", () => {
    const e = { ...NO_EDIT, ratio: "자유", crop: { x: 0.25, y: 0.5, w: 0.5, h: 0.25 } };
    expect(isEdited(e)).toBe(true);
    expect(editedSize(400, 200, e).box).toEqual({ x: 100, y: 100, w: 200, h: 50 });
  });
  it("모서리와 테두리는 사진 밖으로 나가지 않고, 안쪽은 크기를 지킨다", () => {
    expect(dragCrop(start, "nw", -1, -1, null)).toEqual({ x: 0, y: 0, w: 0.9, h: 0.9 });
    expect(dragCrop(start, "e", -0.3, 0.4, null)).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.8 });
    const moved = dragCrop(start, "move", 1, -1, null);
    expect([moved.w, moved.h, moved.y]).toEqual([0.8, 0.8, 0]);
    expect(moved.x).toBeCloseTo(0.2);
  });
  it("비율을 고르면 모서리를 끌어도 비율을 지킨다", () => {
    for (const h of ["nw", "ne", "sw", "se"] as const) for (const d of [-0.6, -0.1, 0.1, 0.6]) {
      const r = dragCrop({ x: 0.2, y: 0.2, w: 0.4, h: 0.2 }, h, d, d / 3, 2);
      expect(r.w / r.h).toBeCloseTo(2);
      expect(Math.min(r.x, r.y)).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.max(r.x + r.w, r.y + r.h)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it("회전·반전하면 범위도 함께 돈다", () => {
    const e = { ...NO_EDIT, ratio: "16:9", crop: { x: 0, y: 0, w: 0.5, h: 0.25 } };
    expect(turnRight(e)).toEqual({ rotate: 90, ratio: "9:16", crop: { x: 0.75, y: 0, w: 0.25, h: 0.5 } });
    expect(mirrored(e).crop).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.25 });
  });
  it("글 속 사진은 비율을 지키며 칸 너비 안에서 바뀐다", () => {
    expect(resizedWidth("e", 400, 200, 100, 0, 50, 800)).toBe(500);
    expect(resizedWidth("nw", 400, 200, 10, 50, 50, 800)).toBe(300);
    expect(resizedWidth("se", 400, 200, 900, 0, 50, 800)).toBe(800);
    expect(resizedWidth("w", 400, 200, 900, 0, 50, 800)).toBe(50);
  });
});
