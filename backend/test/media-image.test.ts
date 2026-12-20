// 사진 올리기 바이트 검사 (button_action.md 3-1, #125): 형식 판별, 머리의 가로·세로, 메타데이터 잘라 내기.
// The files are built by hand from their byte layouts, so each test shows exactly which chunk goes or stays.
import { describe, expect, it } from "vitest";
import {
  FILE_NAME_MAX,
  IMAGE_MAX_SIDE,
  STORAGE_NAME_MAX,
  checkImage,
  EDITED_FROM_MISSING,
  cleanFileName,
  editedFromField,
  exifOrientation,
  orientationSegment,
  sniffImage,
  storageName,
} from "../src/routes/media-image";

const bytes = (...parts: (number[] | Uint8Array | string)[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [...p])));
const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le16 = (n: number) => [n & 0xff, n >> 8];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, n >> 16];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, n >>> 24];
const has = (hay: Uint8Array, needle: string) => String.fromCharCode(...hay).includes(needle);

// ---- JPEG ----
const segment = (marker: number, body: number[] | Uint8Array | string) => {
  const b = bytes(body);
  return bytes([0xff, marker], be16(b.length + 2), b);
};
/** APP1 EXIF (little-endian) with Orientation and a fake GPS text after it. */
const exifApp1 = (orientation: number) =>
  segment(0xe1, bytes("Exif\0\0", "II", le16(42), le32(8), le16(1), le16(0x0112), le16(3), le32(1), le16(orientation), le16(0), le32(0), "GPS-37.5N"));
const jpeg = (width: number, height: number, extra: Uint8Array[] = []) =>
  bytes(
    [0xff, 0xd8],
    segment(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0"),
    ...extra,
    segment(0xe2, "ICC_PROFILE\0colors"),
    segment(0xc0, [8, ...be16(height), ...be16(width), 1, 1, 0x11, 0]),
    segment(0xda, [1, 1, 0, 0, 0x3f, 0]),
    [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56], // image data with a stuffed FF and a restart marker
    [0xff, 0xd9],
  );

describe("형식 판별(앞부분 바이트)", () => {
  it("JPG·PNG·WebP는 맞히고 HEIC는 따로, 나머지는 null", () => {
    expect(sniffImage(jpeg(10, 10))).toBe("image/jpeg");
    expect(sniffImage(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(sniffImage(bytes("RIFF", le32(4), "WEBP"))).toBe("image/webp");
    expect(sniffImage(bytes(be32(24), "ftypheic", be32(0)))).toBe("heic");
    expect(sniffImage(bytes("GIF89a"))).toBeNull();
    expect(sniffImage(bytes("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
    expect(sniffImage(bytes(be32(24), "ftypavif", be32(0)))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });

  it("확장자·종류와 상관없이 바이트로만: SVG·GIF는 format, HEIC는 heic", () => {
    expect(checkImage(bytes("<svg/>"))).toEqual({ ok: false, reason: "format" });
    expect(checkImage(bytes(be32(24), "ftypmif1", be32(0)))).toEqual({ ok: false, reason: "heic" });
  });
});

describe("JPEG", () => {
  it("SOF에서 가로·세로를 읽는다", () => {
    expect(checkImage(jpeg(1920, 1080))).toMatchObject({ ok: true, mime: "image/jpeg", width: 1920, height: 1080 });
  });

  it("APP1(EXIF·위치)·APP13·COM·MPF와 EOI 뒤를 지우고 APP0·ICC·사진 데이터는 그대로", () => {
    const input = bytes(
      jpeg(800, 600, [exifApp1(1), segment(0xed, "Photoshop 3.0\x008BIM-location"), segment(0xfe, "comment by phone"), segment(0xe2, "MPF\0pointers")]),
      [0xff, 0xd8, 0xff, 0xe1, 0, 8, ...bytes("GPS2!!")], // a second image after EOI (gain map) with its own EXIF
    );
    const result = checkImage(input);
    if (!result.ok) throw new Error(result.reason);
    expect(has(result.bytes, "Exif")).toBe(false);
    expect(has(result.bytes, "GPS")).toBe(false);
    expect(has(result.bytes, "8BIM")).toBe(false);
    expect(has(result.bytes, "comment")).toBe(false);
    expect(has(result.bytes, "MPF")).toBe(false);
    expect(has(result.bytes, "JFIF")).toBe(true);
    expect(has(result.bytes, "ICC_PROFILE")).toBe(true);
    expect([...result.bytes.slice(-2)]).toEqual([0xff, 0xd9]);
    expect(result.bytes.length).toBeLessThan(input.length);
  });

  it("방향(Orientation)이 1이 아니면 방향 값 하나만 든 작은 EXIF로 남긴다(위치는 빠짐)", () => {
    const result = checkImage(jpeg(600, 800, [exifApp1(6)]));
    if (!result.ok) throw new Error(result.reason);
    expect(has(result.bytes, "GPS")).toBe(false);
    const app1 = result.bytes.indexOf(0xe1) - 1;
    expect(result.bytes[app1]).toBe(0xff);
    expect(exifOrientation(result.bytes.subarray(app1 + 4, app1 + 2 + ((result.bytes[app1 + 2]! << 8) | result.bytes[app1 + 3]!)))).toBe(6);
  });

  it("옆으로 누운 사진(방향 5~8)은 사람이 보는 가로·세로를 준다 (#624)", () => {
    for (const o of [5, 6, 7, 8]) expect(checkImage(jpeg(600, 800, [exifApp1(o)]))).toMatchObject({ width: 800, height: 600 });
    for (const o of [1, 2, 3, 4]) expect(checkImage(jpeg(600, 800, [exifApp1(o)]))).toMatchObject({ width: 600, height: 800 });
  });

  it("작은 EXIF는 빅 엔디안 TIFF이고 다시 읽으면 같은 방향", () => {
    for (const o of [2, 3, 6, 8]) expect(exifOrientation(orientationSegment(o).subarray(4))).toBe(o);
  });

  it(`가로나 세로가 ${IMAGE_MAX_SIDE}을 넘으면 tooWide`, () => {
    expect(checkImage(jpeg(IMAGE_MAX_SIDE + 1, 100))).toEqual({ ok: false, reason: "tooWide" });
    expect(checkImage(jpeg(100, IMAGE_MAX_SIDE + 1))).toEqual({ ok: false, reason: "tooWide" });
    expect(checkImage(jpeg(IMAGE_MAX_SIDE, IMAGE_MAX_SIDE)).ok).toBe(true);
  });

  it("잘렸거나 SOF·EOI가 없으면 broken", () => {
    const whole = jpeg(100, 100);
    expect(checkImage(whole.subarray(0, 30))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(whole.subarray(0, whole.length - 2))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(bytes([0xff, 0xd8, 0xff, 0xd9]))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(bytes([0xff, 0xd8, 0xff], segment(0xe0, "x").subarray(1)))).toEqual({ ok: false, reason: "broken" });
  });
});

// ---- PNG ----
const chunk = (type: string, data: number[] | Uint8Array | string) => {
  const d = bytes(data);
  return bytes(be32(d.length), type, d, [0, 0, 0, 0]);
};
const png = (width: number, height: number, extra: Uint8Array[] = []) =>
  bytes(
    "\x89PNG\r\n\x1a\n",
    chunk("IHDR", [...be32(width), ...be32(height), 8, 6, 0, 0, 0]),
    chunk("sRGB", [0]),
    ...extra,
    chunk("IDAT", [1, 2, 3]),
    chunk("IEND", []),
  );

describe("PNG", () => {
  it("IHDR에서 가로·세로를 읽는다", () => {
    expect(checkImage(png(1000, 1920))).toMatchObject({ ok: true, mime: "image/png", width: 1000, height: 1920 });
  });

  it("eXIf·tEXt·zTXt·iTXt와 IEND 뒤를 지우고 sRGB·IDAT는 그대로", () => {
    const result = checkImage(
      bytes(png(10, 10, [chunk("eXIf", "GPS"), chunk("tEXt", "Author\0me"), chunk("zTXt", "x"), chunk("iTXt", "XML:com.adobe.xmp")]), "trailing"),
    );
    if (!result.ok) throw new Error(result.reason);
    expect(result.bytes).toEqual(png(10, 10));
  });

  it("IHDR가 처음이 아니거나 잘렸으면 broken, 넘으면 tooWide", () => {
    expect(checkImage(bytes("\x89PNG\r\n\x1a\n", chunk("tEXt", "x"), chunk("IEND", [])))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(png(10, 10).subarray(0, 40))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(png(2000, 10))).toEqual({ ok: false, reason: "tooWide" });
  });
});

// ---- WebP ----
const riffChunk = (type: string, data: number[] | Uint8Array | string) => {
  const d = bytes(data);
  return bytes(type, le32(d.length), d, d.length & 1 ? [0] : []);
};
const webp = (...chunks: Uint8Array[]) => {
  const body = bytes(...chunks);
  return bytes("RIFF", le32(body.length + 4), "WEBP", body);
};
const vp8 = (width: number, height: number) => riffChunk("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(width), ...le16(height), 7]);
const vp8l = (width: number, height: number) => {
  const bits = (width - 1) | ((height - 1) << 14);
  return riffChunk("VP8L", [0x2f, ...le32(bits >>> 0), 9]);
};
const vp8x = (flags: number, width: number, height: number) => riffChunk("VP8X", [flags, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]);

describe("WebP", () => {
  it("VP8·VP8L·VP8X 머리에서 가로·세로를 읽는다", () => {
    expect(checkImage(webp(vp8(640, 480)))).toMatchObject({ ok: true, mime: "image/webp", width: 640, height: 480 });
    expect(checkImage(webp(vp8l(1920, 7)))).toMatchObject({ width: 1920, height: 7 });
    expect(checkImage(webp(vp8x(0, 300, 200), vp8(300, 200)))).toMatchObject({ width: 300, height: 200 });
  });

  it("EXIF·XMP 조각을 지우고 VP8X 표시 비트와 RIFF 길이를 고친다", () => {
    const flags = 0x08 | 0x04 | 0x10; // EXIF, XMP, alpha
    const result = checkImage(webp(vp8x(flags, 300, 200), vp8(300, 200), riffChunk("EXIF", "GPS-x"), riffChunk("XMP ", "<xmp/>")));
    if (!result.ok) throw new Error(result.reason);
    expect(result.bytes).toEqual(webp(vp8x(0x10, 300, 200), vp8(300, 200)));
  });

  it("RIFF 길이가 파일보다 길거나 머리가 틀리면 broken, 넘으면 tooWide", () => {
    const whole = webp(vp8(10, 10));
    expect(checkImage(whole.subarray(0, whole.length - 3))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(webp(riffChunk("VP8 ", [0, 0, 0, 1, 2, 3, 0, 0, 0, 0])))).toEqual({ ok: false, reason: "broken" });
    expect(checkImage(webp(vp8l(1921, 10)))).toEqual({ ok: false, reason: "tooWide" });
  });
});

describe("파일 이름", () => {
  it(`앞뒤 공백을 지우고 1~${FILE_NAME_MAX}자만`, () => {
    expect(cleanFileName("  제주 바다.jpg ")).toBe("제주 바다.jpg");
    expect(cleanFileName("   ")).toBeUndefined();
    expect(cleanFileName("a".repeat(FILE_NAME_MAX + 1))).toBeUndefined();
    expect(cleanFileName(undefined)).toBeUndefined();
  });

  it(`저장 위치용 이름: 공백·영문 숫자 ._- 밖의 글자는 -, ${STORAGE_NAME_MAX}자까지`, () => {
    expect(storageName("제주 바다 (1).jpg")).toBe("-------1-.jpg");
    expect(storageName("../../etc/passwd")).toBe("..-..-etc-passwd");
    expect(storageName("a".repeat(200))).toHaveLength(STORAGE_NAME_MAX);
  });
});

describe("사진 편집 저장 editedFrom 칸(#347)", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  it("안 보내면 일반 올리기, 사진 id 모양이면 그 id", () => {
    expect(editedFromField(null)).toBeUndefined();
    expect(editedFromField(undefined)).toBeUndefined();
    expect(editedFromField(id)).toBe(id);
  });
  it("빈 값·id 아님·파일 칸은 400(남의 사진과 같은 문구)", () => {
    for (const bad of ["", " ", "abc", id.toUpperCase(), ` ${id}`, `${id}x`, 1, new Blob(["x"])]) expect(editedFromField(bad)).toBe(false);
    expect(EDITED_FROM_MISSING).toBe("편집할 원본 사진을 찾을 수 없어요.");
  });
});
