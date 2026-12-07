// 사진 올리기·보기 (button_action.md 3-1, #125). mediaRouter is mounted at /api/media.
// The server never decodes a photo (free plan: 10ms CPU per request, 팀장님 2026-12-07 결정): media-image.ts reads
// the header bytes, checks format and size, and cuts metadata chunks out. The screen rotates and shrinks with canvas.
import express, { Router, type RequestHandler } from "express";
import { env } from "cloudflare:workers";
import type { UploadedImage } from "@api/media";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { IMAGE_MAX_BYTES, IMAGE_MESSAGES, MEDIA_ID, checkImage, cleanFileName, storageName } from "./media-image";

/** The multipart wrapper (boundaries, part headers) on top of one 10MB photo. */
const MULTIPART_OVERHEAD = 64 * 1024;
const BODY_MAX = IMAGE_MAX_BYTES + MULTIPART_OVERHEAD;

const invalid = (reason: keyof typeof IMAGE_MESSAGES) => new ApiError(400, "VALIDATION_FAILED", IMAGE_MESSAGES[reason]);
const tooLarge = () => new ApiError(413, "PAYLOAD_TOO_LARGE", IMAGE_MESSAGES.tooLarge);
const notMultipart = () => new ApiError(400, "VALIDATION_FAILED", "사진을 multipart/form-data의 file 칸으로 보내 주세요.");
const mediaNotFound = () => new ApiError(404, "NOT_FOUND", "사진을 찾을 수 없습니다.");

/** 401 before a byte of the body is read, then 413 from Content-Length so a huge upload is not read at all. */
const beforeBody: RequestHandler = (req, res, next) => {
  requireUser(res);
  const length = Number(req.get("Content-Length"));
  if (Number.isFinite(length) && length > BODY_MAX) throw tooLarge();
  if (!req.is("multipart/form-data")) throw notMultipart();
  next();
};

/** The raw body, with the generic 413 of express.raw turned into the photo sentence. */
const readBody: RequestHandler = (req, res, next) => {
  express.raw({ type: "multipart/form-data", limit: BODY_MAX })(req, res, (error?: unknown) => {
    if ((error as { type?: string } | undefined)?.type === "entity.too.large") return next(tooLarge());
    next(error);
  });
};

/** What one upload carries, taken out of the multipart body before idempotent runs. */
interface Upload {
  fileName: string;
  bytes: Uint8Array;
}

/**
 * Takes the file out of the multipart body, then sets req.body to the SHA-256 of its name and bytes for idempotent.
 * Not the raw body: curl and browsers draw a new multipart boundary every time, so a retry of the same photo would look
 * like other content (409). Not JSON.stringify either (what idempotent does with req.body): 10MB would become a 30MB
 * string and spend the CPU limit; crypto.subtle hashes in native code.
 */
const readUpload: RequestHandler = async (req, res, next) => {
  const raw: unknown = req.body;
  if (!(raw instanceof Uint8Array)) throw notMultipart();
  let form: FormData;
  try {
    form = await new Response(raw, { headers: { "Content-Type": req.get("Content-Type") ?? "" } }).formData();
  } catch {
    throw notMultipart();
  }
  const file = form.get("file");
  if (file === null || typeof file === "string") throw new ApiError(400, "VALIDATION_FAILED", "사진을 file 칸으로 보내 주세요.");
  const fileName = cleanFileName(file.name);
  if (fileName === undefined) throw invalid("fileName");
  if (file.size > IMAGE_MAX_BYTES) throw tooLarge();
  if (file.size === 0) throw invalid("broken");
  const upload: Upload = { fileName, bytes: new Uint8Array(await file.arrayBuffer()) };
  res.locals.upload = upload;
  const name = new TextEncoder().encode(`${fileName}
`);
  const digest = await crypto.subtle.digest("SHA-256", await new Blob([name, upload.bytes]).arrayBuffer());
  req.body = { file: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") };
  next();
};

export const mediaRouter = Router();

/**
 * 사진 올리기 (3-1). Order: login → 10MB → multipart file → file name → idempotency → first bytes (JPG·PNG·WebP) →
 * header size (each side ≤ 1920) → metadata cut out → R2 → media row (post_id NULL until a post uses it).
 * The same key with the same file name and bytes replays the first answer; with another file it is 409.
 * R2 is written first, so a row never points at a missing object; an object whose row failed is left for the clean-up job.
 */
mediaRouter.post("/images", beforeBody, readBody, readUpload, idempotent, async (_req, res) => {
  const userId = requireUser(res);
  const { fileName, bytes }: Upload = res.locals.upload;
  const checked = checkImage(bytes);
  if (!checked.ok) throw invalid(checked.reason);

  const id = crypto.randomUUID();
  const storageKey = `editor-media/${userId}/${id}-${storageName(fileName)}`;
  await env.MEDIA.put(storageKey, checked.bytes, { httpMetadata: { contentType: checked.mime } });
  const insert = env.DB.prepare(
    `INSERT INTO media (id, owner_id, kind, mime, bytes, file_name, storage_key, width, height)
     VALUES (?, ?, 'IMAGE', ?, ?, ?, ?, ?, ?)`,
  ).bind(id, userId, checked.mime, checked.bytes.length, fileName, storageKey, checked.width, checked.height);
  const data: UploadedImage = { id, width: checked.width, height: checked.height };
  await saveOnce(res, [insert], data, { status: 201 });
});

/**
 * 사진 보기 (3-1 미리보기, 글 보기). No sign-in: the id is a random UUID. Matching a post's visibility comes with
 * binding photos to posts (later issue). A photo never changes (an edit is a new id), so browsers keep it for a year.
 */
mediaRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  if (!MEDIA_ID.test(id)) throw mediaNotFound();
  const row = await env.DB.prepare("SELECT storage_key, mime FROM media WHERE id = ? AND kind = 'IMAGE'")
    .bind(id)
    .first<{ storage_key: string; mime: string }>();
  if (!row) throw mediaNotFound();
  const object = await env.MEDIA.get(row.storage_key);
  if (!object) throw mediaNotFound();
  res.set({
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    ETag: object.httpEtag,
  });
  res.send(Buffer.from(await object.arrayBuffer()));
});
