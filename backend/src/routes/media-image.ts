// 사진 올리기의 바이트 검사 (button_action.md 3-1, #125). No Workers imports, so it is unit-tested.
// The server never decodes a photo: the free plan gives a request 10ms of CPU (팀장님 2026-12-07 결정).
// Everything here reads only the file's header and chunk lengths, and cuts metadata chunks out by byte ranges.
import { Buffer } from "node:buffer";

/** 사진 1장 10MB. */
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
/** 가로·세로 모두 이 값 이하만 받는다. The screen shrinks the longer side to 1920 before uploading. */
export const IMAGE_MAX_SIDE = 1920;
/** multipart 파일 이름 1~180자 (media.file_name CHECK). */
export const FILE_NAME_MAX = 180;
/** Characters of the cleaned file name kept in the R2 key. */
export const STORAGE_NAME_MAX = 96;

export const IMAGE_MESSAGES = {
  fileName: "파일 이름을 확인할 수 없습니다. 다시 선택해 주세요.",
  tooLarge: "이미지는 10MB 이하만 올릴 수 있습니다.",
  format: "JPG·PNG·WebP 이미지만 올릴 수 있습니다.",
  heic: "HEIC 사진은 JPG로 바꿔서 올려 주세요.",
  tooWide: `사진은 가로·세로 ${IMAGE_MAX_SIDE}px 이하만 올릴 수 있습니다.`,
  broken: "사진 파일이 손상되었습니다.",
} as const;

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export type ImageCheck =
  | { ok: true; mime: ImageMime; width: number; height: number; bytes: Uint8Array }
  | { ok: false; reason: keyof typeof IMAGE_MESSAGES };

/** A broken header: thrown inside the readers, turned into reason "broken" by checkImage. */
class Broken extends Error {}

const ascii = (b: Uint8Array, at: number, length: number) => String.fromCharCode(...b.subarray(at, at + length));
const be16 = (b: Uint8Array, at: number) => {
  if (at + 2 > b.length) throw new Broken();
  return (b[at]! << 8) | b[at + 1]!;
};
const be32 = (b: Uint8Array, at: number) => {
  if (at + 4 > b.length) throw new Broken();
  return ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
};
const le16 = (b: Uint8Array, at: number) => {
  if (at + 2 > b.length) throw new Broken();
  return b[at]! | (b[at + 1]! << 8);
};
const le24 = (b: Uint8Array, at: number) => {
  if (at + 3 > b.length) throw new Broken();
  return le16(b, at) | (b[at + 2]! << 16);
};
const le32 = (b: Uint8Array, at: number) => (le16(b, at) | (le16(b, at + 2) << 16)) >>> 0;

/** Joins byte ranges into one array (one copy, no decoding). */
function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);

/** The format from the first bytes; the file name and the browser's type are never trusted. */
export function sniffImage(b: Uint8Array): ImageMime | "heic" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp" && HEIC_BRANDS.has(ascii(b, 8, 4))) return "heic";
  return null;
}

// ---- JPEG ----

const EOI = Buffer.from([0xff, 0xd9]);

/** SOF markers carry the frame size; C4 (DHT), C8 (JPG) and CC (DAC) are not frames. */
const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
/** Markers that have no length field. */
const standalone = (m: number) => m === 0x01 || (m >= 0xd0 && m <= 0xd7);

/** The EXIF Orientation (1–8) inside an APP1 segment body, or undefined. */
export function exifOrientation(body: Uint8Array): number | undefined {
  if (body.length < 14 || ascii(body, 0, 6) !== "Exif\0\0") return undefined;
  const tiff = body.subarray(6);
  const order = ascii(tiff, 0, 2);
  if (order !== "II" && order !== "MM") return undefined;
  const u16 = (at: number) => (order === "II" ? le16(tiff, at) : be16(tiff, at));
  const u32 = (at: number) => (order === "II" ? le32(tiff, at) : be32(tiff, at));
  try {
    const ifd = u32(4);
    const count = u16(ifd);
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) {
        const value = u16(entry + 8);
        return value >= 1 && value <= 8 ? value : undefined;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** An APP1 segment holding only the Orientation tag (big-endian TIFF, one IFD entry). */
export function orientationSegment(orientation: number): Uint8Array {
  // prettier-ignore
  const body = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // "MM", 42, IFD0 at 8
    0x00, 0x01, // 1 entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // Orientation, SHORT, 1, value
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ];
  const length = body.length + 2;
  return Uint8Array.from([0xff, 0xe1, length >> 8, length & 0xff, ...body]);
}

/**
 * Size and the cleaned bytes of a JPEG. Removed: APP1 (EXIF·XMP), APP13 (IPTC), COM, APP2 "MPF" (pointers to the
 * images after EOI) and everything after EOI (iPhone gain maps can carry their own EXIF). Kept: APP0, APP2 ICC,
 * APP14 Adobe and the image data. A non-default Orientation is put back as a tiny APP1 so the photo does not lie down.
 */
function readJpeg(b: Uint8Array): { width: number; height: number; bytes: Uint8Array } {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let orientationAt = -1; // index in parts where the first APP1 was
  let orientation: number | undefined;
  let at = 2;
  for (;;) {
    if (at >= b.length) throw new Broken();
    if (b[at] !== 0xff) throw new Broken();
    let m = b[at + 1] ?? 0;
    let fill = 0;
    while (m === 0xff) {
      fill++;
      m = b[at + 1 + fill] ?? 0;
    }
    const start = at;
    at += 2 + fill;
    if (standalone(m)) {
      parts.push(b.subarray(start, at));
      continue;
    }
    if (m === 0xd9) throw new Broken(); // EOI before any image data
    const length = be16(b, at);
    if (length < 2 || at + length > b.length) throw new Broken();
    const body = b.subarray(at + 2, at + length);
    const end = at + length;
    if (isSof(m)) {
      if (body.length < 5) throw new Broken();
      height = be16(body, 1);
      width = be16(body, 3);
    }
    const drop = m === 0xe1 || m === 0xed || m === 0xfe || (m === 0xe2 && ascii(body, 0, 4) === "MPF\0");
    if (m === 0xe1) {
      orientation ??= exifOrientation(body);
      if (orientationAt < 0) orientationAt = parts.length;
    }
    if (!drop) parts.push(b.subarray(start, end));
    at = end;
    if (m === 0xda) {
      // Entropy-coded data follows. 0xFF inside it is followed by 0x00 or a restart marker, so the first FF D9 is EOI.
      // Buffer.indexOf finds the two bytes in native code (~1ms for 10MB). A byte-by-byte JS loop took 7–40ms and
      // a loop over each 0xFF still 6–9ms, past the free plan's 10ms CPU limit.
      const found = Buffer.from(b.buffer, b.byteOffset, b.length).indexOf(EOI, at);
      if (found < 0) throw new Broken();
      parts.push(b.subarray(at, found + 2));
      break;
    }
  }
  if (width === 0 || height === 0) throw new Broken();
  if (orientation !== undefined && orientation !== 1) parts.splice(orientationAt, 0, orientationSegment(orientation));
  // Orientation 5 to 8 lies on its side in the file: the size is the one people see, so the screen keeps the right place (#624).
  if (orientation !== undefined && orientation >= 5) [width, height] = [height, width];
  return { width, height, bytes: join(parts) };
}

// ---- PNG ----

/** Text and EXIF chunks; tIME is kept (no place or person). */
const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

function readPng(b: Uint8Array): { width: number; height: number; bytes: Uint8Array } {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let width = 0;
  let height = 0;
  let at = 8;
  for (;;) {
    const length = be32(b, at);
    const type = ascii(b, at + 4, 4);
    const end = at + 12 + length;
    if (end > b.length) throw new Broken();
    if (at === 8) {
      if (type !== "IHDR" || length < 8) throw new Broken();
      width = be32(b, at + 8);
      height = be32(b, at + 12);
    }
    if (!PNG_DROP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") break;
  }
  if (width === 0 || height === 0) throw new Broken();
  return { width, height, bytes: join(parts) };
}

// ---- WebP ----

const VP8X_EXIF = 0x08;
const VP8X_XMP = 0x04;

function readWebp(b: Uint8Array): { width: number; height: number; bytes: Uint8Array } {
  const riffEnd = 8 + le32(b, 4);
  if (riffEnd > b.length || riffEnd < 12) throw new Broken();
  const parts: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let vp8x: Uint8Array | undefined;
  let at = 12;
  while (at < riffEnd) {
    const type = ascii(b, at, 4);
    const size = le32(b, at + 4);
    const end = at + 8 + size + (size & 1);
    if (at + 8 + size > riffEnd) throw new Broken();
    const data = b.subarray(at + 8, at + 8 + size);
    if (type === "VP8X") {
      if (size < 10) throw new Broken();
      width = le24(data, 4) + 1;
      height = le24(data, 7) + 1;
      vp8x = Uint8Array.from(b.subarray(at, Math.min(end, riffEnd)));
      vp8x[8] = vp8x[8]! & ~(VP8X_EXIF | VP8X_XMP);
      parts.push(vp8x);
    } else if (type === "EXIF" || type === "XMP ") {
      // dropped
    } else {
      if (!vp8x && type === "VP8 ") {
        if (size < 10 || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) throw new Broken();
        width = le16(data, 6) & 0x3fff;
        height = le16(data, 8) & 0x3fff;
      } else if (!vp8x && type === "VP8L") {
        if (size < 5 || data[0] !== 0x2f) throw new Broken();
        const bits = le32(data, 1);
        width = (bits & 0x3fff) + 1;
        height = ((bits >>> 14) & 0x3fff) + 1;
      }
      parts.push(b.subarray(at, Math.min(end, riffEnd)));
    }
    at = end;
  }
  if (width === 0 || height === 0) throw new Broken();
  const body = join(parts);
  const header = new Uint8Array(12);
  header.set(b.subarray(0, 12));
  const riffSize = body.length + 4;
  header.set([riffSize & 0xff, (riffSize >>> 8) & 0xff, (riffSize >>> 16) & 0xff, riffSize >>> 24], 4);
  return { width, height, bytes: join([header, body]) };
}

/**
 * Checks one uploaded photo by its bytes and returns it with the metadata chunks cut out.
 * Order: format (first bytes) → header size (each side 1–1920) → cleaned bytes. The 10MB limit is checked by the caller
 * before the bytes are read.
 */
export function checkImage(bytes: Uint8Array): ImageCheck {
  const kind = sniffImage(bytes);
  if (kind === "heic") return { ok: false, reason: "heic" };
  if (kind === null) return { ok: false, reason: "format" };
  try {
    const read = kind === "image/jpeg" ? readJpeg(bytes) : kind === "image/png" ? readPng(bytes) : readWebp(bytes);
    if (read.width > IMAGE_MAX_SIDE || read.height > IMAGE_MAX_SIDE) return { ok: false, reason: "tooWide" };
    return { ok: true, mime: kind, ...read };
  } catch (error) {
    if (error instanceof Broken) return { ok: false, reason: "broken" };
    throw error;
  }
}

/** The multipart file name, trimmed; undefined when empty or longer than FILE_NAME_MAX. */
export function cleanFileName(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= FILE_NAME_MAX ? trimmed : undefined;
}

/** The file name as it goes into the R2 key: spaces and anything but A-Z a-z 0-9 . _ - become "-", at most 96. */
export function storageName(name: string): string {
  return name.replace(/\s/g, "-").replace(/[^A-Za-z0-9._-]/g, "-").slice(0, STORAGE_NAME_MAX);
}

/** media ids are crypto.randomUUID(); anything else cannot be one. */
export const MEDIA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---- 사진 편집 저장 (button_action.md 3-2, #347) ----

/** The 400 for an editedFrom that is not one of my photos; the same words for someone else's photo, so it tells nothing. */
export const EDITED_FROM_MISSING = "편집할 원본 사진을 찾을 수 없어요.";

/**
 * The multipart editedFrom field of a photo upload: undefined when not sent (a plain upload), the id when it can be a
 * media id, false for anything else (a file, "", not an id), which is the same 400 as a photo that is not mine.
 */
export function editedFromField(value: unknown): string | undefined | false {
  if (value === null || value === undefined) return undefined;
  return typeof value === "string" && MEDIA_ID.test(value) ? value : false;
}

// ---- 사진 보기 권한 (#136) ----

/** What GET /api/media/:id reads about one photo to decide who may see it. SQL gives 0/1 for the flags. */
export interface PhotoUse {
  owner_id: string;
  /** Used outside posts (블로그 프로필 사진·커버 …). Always 0 until that table exists (#136, 세웅님 프로필 사진 이슈). */
  outside: number;
  /** In the body of at least one post (post_media). */
  bound: number;
  /** In the body of at least one published, public, not deleted post. */
  public_post: number;
  /** In the body of a published, not deleted neighbor or mutual post the viewer may read (#245), or of a 보호 post (#254). */
  reader_post: number;
}

/**
 * Who may see a photo (#136, 세웅님과 맞춘 순서): ① used outside posts → everyone; ② in a post → whoever can read one
 * of those posts (a public published post: everyone; a neighbour post: the readers canRead allows, #245; private,
 * draft or trashed: only the author, who owns the photo);
 * ③ not in any post yet → everyone (the id is a random UUID). "hidden" answers 404 as if the photo did not exist.
 */
export function photoAccess(use: PhotoUse, viewer: string | null): "everyone" | "owner" | "reader" | "hidden" {
  if (use.outside || !use.bound || use.public_post) return "everyone";
  if (viewer !== null && viewer === use.owner_id) return "owner";
  return use.reader_post ? "reader" : "hidden";
}
