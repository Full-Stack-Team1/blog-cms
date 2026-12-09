// 파일 올리기·내려받기의 검사 (button_action.md 3-5, #149). No Workers imports, so it is unit-tested.
// A file is stored as sent (no decoding, no metadata cutting); the server only refuses executables and decides
// who may download it.

/** 파일 1개 10MB (화면과 같은 상수). */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;

export const FILE_MESSAGES = {
  fileName: "파일 이름을 확인할 수 없습니다. 다시 선택해 주세요.",
  tooLarge: "파일은 10MB 이하만 올릴 수 있습니다.",
  executable: "실행 파일은 올릴 수 없습니다.",
  empty: "빈 파일은 올릴 수 없습니다.",
} as const;

/** Files are served as bytes to save, never as something a browser would open or run. */
export const FILE_MIME = "application/octet-stream";

/** Extensions that run when opened on Windows, macOS, Linux or Android. Compared lower-cased, after the last ".". */
const BLOCKED_EXTENSIONS = new Set([
  "exe", "msi", "msp", "bat", "cmd", "com", "scr", "pif", "cpl", "ps1", "psm1", "vbs", "vbe", "js", "jse", "wsf", "wsh",
  "hta", "lnk", "reg", "jar", "apk", "dll", "sys", "sh", "bash", "csh", "ksh", "run", "app", "command", "dmg", "pkg",
]);

/** Leading bytes of executables whatever the name says: Windows PE (MZ), Linux ELF, macOS Mach-O (32/64-bit, both byte orders, universal). */
function looksExecutable(b: Uint8Array): boolean {
  if (b.length >= 2 && b[0] === 0x4d && b[1] === 0x5a) return true; // "MZ"
  if (b.length >= 4 && b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return true; // "\x7fELF"
  if (b.length < 4) return false;
  const head = ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0;
  // Mach-O: FEEDFACE/FEEDFACF and their byte-swapped forms. CAFEBABE (universal) is also a Java class file, which runs too.
  return [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(head);
}

/** The extension after the last "." (lower-cased), or "" when the name has none. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * Refused by name (a blocked extension) or by content (executable leading bytes), so renaming does not get past it.
 * Trailing dots and spaces are dropped before the extension is read: Windows drops them when saving, so "run.bat. "
 * would be saved and run as run.bat (#152 팀장님 리뷰).
 */
export function isExecutable(name: string, bytes: Uint8Array): boolean {
  return BLOCKED_EXTENSIONS.has(extensionOf(name.replace(/[. ]+$/, ""))) || looksExecutable(bytes);
}

/**
 * Content-Disposition for a download. filename* carries the real name in UTF-8 (RFC 5987), so a Korean name is not
 * broken; filename is an ASCII fallback for old clients. Quotes, backslashes and line breaks cannot reach the header.
 */
export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** What GET /api/media/:id/download reads about one file. SQL gives 0/1 for the flags. */
export interface FileUse {
  owner_id: string;
  /** In the body of at least one post (post_media). */
  bound: number;
  /** In the body of at least one published, public, not deleted post. */
  public_post: number;
  /** In the body of a published, not deleted neighbor or mutual post the viewer may read (#245), or of a 보호 post (#254). */
  reader_post: number;
}

/**
 * Who may download a file (#149). Unlike a photo, a file not in any post is its owner's only (3-5 "본인 글의 파일만").
 * In a public published post: everyone. In a neighbour post: the readers canRead allows (#245). Only in private, draft
 * or trashed posts: the author, who owns the file.
 * "hidden" answers 404 as if the file did not exist.
 */
export function downloadAccess(use: FileUse, viewer: string | null): "everyone" | "owner" | "reader" | "hidden" {
  if (use.bound && use.public_post) return "everyone";
  if (viewer !== null && viewer === use.owner_id) return "owner";
  return use.bound && use.reader_post ? "reader" : "hidden";
}
