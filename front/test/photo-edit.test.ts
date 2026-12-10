import { describe, expect, it } from "vitest";
import { cropBox, editFilter, isEdited, NO_EDIT } from "@/utils/photo-edit";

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
    expect(editFilter({ ...NO_EDIT, gray: 40 })).toBe("brightness(100%) grayscale(40%)");
  });
});
