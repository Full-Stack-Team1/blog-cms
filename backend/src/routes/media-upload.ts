// 사진 올리기 POST /api/media/images (button_action.md 3-1, #125) and 파일 올리기 POST /api/media/files (3-5, #149),
// handled before Express. Through Express a 10MB upload spent 150–440ms CPU reading and parsing the body (free plan:
// 10ms per request), so index.ts sends these paths here and the Workers Request is read natively with request.formData().
// 팀장님 2026-12-07: "업로드 경로만 Express 밖으로, 바이트 검사(media-image.ts)는 그대로".
// Express is skipped, so the request entrance (button_action.md 0절) is repeated here in the same order with the same
// answers: same origin (403) → login cookie → rate limit (429) → sign-in required (401) → this route.
// Shared files (http/) are not changed; their Workers-free helpers are reused, and the Idempotency-Key SQL mirrors
// http/idempotency.ts (keep the two the same).
import { env } from "cloudflare:workers";
import type { UploadedFile, UploadedImage } from "@api/media";
import { ApiError } from "../http/errors";
import { okBody } from "../http/response";
import { IDEMPOTENCY_TTL_HOURS, parseIdempotencyKey, requestHash } from "../http/request-guards";
import { sessionFromCookie, usableSecret } from "./auth-jwt";
import { FILE_MAX_BYTES, FILE_MESSAGES, FILE_MIME, isExecutable } from "./media-file";
import {
  EDITED_FROM_MISSING,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  checkImage,
  cleanFileName,
  editedFromField,
  storageName,
} from "./media-image";

/** The multipart wrapper (boundaries, part headers) on top of one 10MB file. */
const MULTIPART_OVERHEAD = 64 * 1024;
/** Bytes from each end of the file that go into the Idempotency-Key fingerprint. */
const FINGERPRINT_EDGE = 64 * 1024;

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const CUTOFF = `strftime('%Y-%m-%dT%H:%M:%fZ','now','-' || ? || ' hours')`;

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** What one kind of upload checks and stores; everything else (entrance, idempotency, R2, media row) is shared. */
interface UploadKind {
  /** The word in the messages: 사진 or 파일. */
  noun: string;
  maxBytes: number;
  messages: { fileName: string; tooLarge: string; empty: string };
  /** Takes editedFrom (사진 편집 저장, #347): photos only. */
  editable: boolean;
  /** Checks the bytes and returns what to store and answer, or throws a 400. */
  accept(fileName: string, bytes: Uint8Array): {
    kind: "IMAGE" | "FILE";
    mime: string;
    bytes: Uint8Array;
    width: number | null;
    height: number | null;
    data: UploadedImage | UploadedFile;
  };
}

const KINDS: Record<string, UploadKind> = {
  "/api/media/images": {
    noun: "사진",
    maxBytes: IMAGE_MAX_BYTES,
    messages: { fileName: IMAGE_MESSAGES.fileName, tooLarge: IMAGE_MESSAGES.tooLarge, empty: IMAGE_MESSAGES.broken },
    editable: true,
    accept(_fileName, bytes) {
      const checked = checkImage(bytes);
      if (!checked.ok) throw invalid(IMAGE_MESSAGES[checked.reason]);
      return {
        kind: "IMAGE", mime: checked.mime, bytes: checked.bytes, width: checked.width, height: checked.height,
        data: { id: "", width: checked.width, height: checked.height, editedFrom: null },
      };
    },
  },
  "/api/media/files": {
    noun: "파일",
    maxBytes: FILE_MAX_BYTES,
    messages: FILE_MESSAGES,
    editable: false,
    accept(fileName, bytes) {
      if (isExecutable(fileName, bytes)) throw invalid(FILE_MESSAGES.executable);
      return { kind: "FILE", mime: FILE_MIME, bytes, width: null, height: null, data: { id: "", fileName, bytes: bytes.length } };
    },
  },
};

/** The upload paths index.ts sends here instead of to Express. */
export const isUploadPath = (pathname: string) => Object.hasOwn(KINDS, pathname);

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });

/** Same rule as http/same-origin.ts: an Origin header must be this host or one of ALLOWED_ORIGINS. */
function checkOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "CROSS_ORIGIN", "허용되지 않은 요청입니다.");
  }
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((value: string) => value.trim()).filter(Boolean);
  if (originHost === new URL(request.url).host || allowed.includes(origin)) return;
  throw new ApiError(403, "CROSS_ORIGIN", "허용되지 않은 요청입니다.");
}

/** Same keys as http/rate-limit.ts: per user when signed in, otherwise per IP. */
async function checkRate(request: Request, userId: string | undefined): Promise<void> {
  const key = userId ? `user:${userId}` : `ip:${request.headers.get("cf-connecting-ip") ?? "unknown"}`;
  const { success } = await env.API_RATE_LIMITER.limit({ key });
  if (!success) throw new ApiError(429, "TOO_MANY_REQUESTS", "요청이 많습니다. 1분 후 다시 시도해 주세요.");
}

/** The stored first answer for this key, 409 when the key came with another file, or null when the key is new. */
async function replay(userId: string, key: string, hash: string): Promise<Response | null> {
  const row = await env.DB.prepare(
    `SELECT request_hash, status, response FROM idempotency_keys WHERE user_id = ? AND idem_key = ? AND created_at > ${CUTOFF}`,
  )
    .bind(userId, key, IDEMPOTENCY_TTL_HOURS)
    .first<{ request_hash: string; status: number; response: string }>();
  if (!row) return null;
  if (row.request_hash !== hash) {
    throw new ApiError(409, "CONFLICT", "같은 Idempotency-Key로 다른 내용을 보냈어요. 새 키로 다시 보내 주세요.");
  }
  return new Response(row.response, {
    status: row.status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Idempotent-Replayed": "true" },
  });
}

async function upload(request: Request, path: string, spec: UploadKind): Promise<Response> {
  checkOrigin(request);
  // Read like auth-session.ts: JWT_SECRET is in the generated Env type only where /.dev.vars exists, so `pnpm check`
  // on a checkout without it would fail on env.JWT_SECRET (#129 review).
  const secret = usableSecret((env as unknown as Record<string, unknown>).JWT_SECRET);
  const user = await sessionFromCookie(request.headers.get("cookie") ?? undefined, secret);
  await checkRate(request, user?.userId);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  const userId = user.userId;

  const notMultipart = () => invalid(`${spec.noun}을 multipart/form-data의 file 칸으로 보내 주세요.`);
  const tooLarge = () => new ApiError(413, "PAYLOAD_TOO_LARGE", spec.messages.tooLarge);
  // 413 from Content-Length before a byte of the body is read; the file size is checked again below.
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > spec.maxBytes + MULTIPART_OVERHEAD) throw tooLarge();
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) throw notMultipart();
  const key = parseIdempotencyKey(request.headers.get("idempotency-key") ?? undefined);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw notMultipart();
  }
  const file = form.get("file");
  if (file === null || typeof file === "string") throw invalid(`${spec.noun}을 file 칸으로 보내 주세요.`);
  const fileName = cleanFileName(file.name);
  if (fileName === undefined) throw invalid(spec.messages.fileName);
  if (file.size > spec.maxBytes) throw tooLarge();
  if (file.size === 0) throw invalid(spec.messages.empty);
  // 사진 편집 저장(#347): the photo this one was edited from. The files route ignores the field, as before.
  const editedFrom = spec.editable ? editedFromField(form.get("editedFrom")) : undefined;
  if (editedFrom === false) throw invalid(EDITED_FROM_MISSING);
  const bytes = new Uint8Array(await file.arrayBuffer());

  // The multipart boundary changes on every send, so the fingerprint is the file, not the raw body. Hashing all 10MB
  // cost tens of ms of CPU, so it is the name, the size and the first and last 64KB: enough to tell a retry of the
  // same file from another file sent with the same key (which is already a client bug).
  const name = new TextEncoder().encode(`${fileName}\n${bytes.length}\n`);
  const digest = await crypto.subtle.digest("SHA-256", await new Blob([name, bytes.subarray(0, FINGERPRINT_EDGE), bytes.subarray(-FINGERPRINT_EDGE)]).arrayBuffer());
  const fileHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  // A plain upload keeps the same fingerprint as before; editedFrom joins it only when sent (#347 정할 것 6).
  const hash = await requestHash("POST", path, editedFrom === undefined ? { file: fileHash } : { file: fileHash, editedFrom });
  const replayed = await replay(userId, key, hash);
  if (replayed) return replayed;

  const accepted = spec.accept(fileName, bytes);

  // A copy of a copy records the first original (#347 정할 것 3), so the clean-up job (#201) sees one level only.
  // Checked before R2, so a refused upload leaves nothing behind.
  let original: string | null = null;
  if (editedFrom !== undefined) {
    const row = await env.DB.prepare(
      `SELECT coalesce(edited_from, id) AS original FROM media WHERE id = ? AND owner_id = ? AND kind = 'IMAGE'`,
    )
      .bind(editedFrom, userId)
      .first<{ original: string }>();
    if (!row) throw invalid(EDITED_FROM_MISSING);
    original = row.original;
  }

  // R2 first, so a media row never points at a missing object; an object whose row failed is left for the clean-up job.
  const id = crypto.randomUUID();
  const storageKey = `editor-media/${userId}/${id}-${storageName(fileName)}`;
  await env.MEDIA.put(storageKey, accepted.bytes, { httpMetadata: { contentType: accepted.mime } });

  const body = okBody(spec.editable ? { ...accepted.data, id, editedFrom: original } : { ...accepted.data, id });
  const dropExpired = env.DB.prepare(`DELETE FROM idempotency_keys WHERE user_id = ? AND idem_key = ? AND created_at <= ${CUTOFF}`)
    .bind(userId, key, IDEMPOTENCY_TTL_HOURS);
  const insert = env.DB.prepare(
    `INSERT INTO media (id, owner_id, kind, mime, bytes, file_name, storage_key, width, height, edited_from)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, userId, accepted.kind, accepted.mime, accepted.bytes.length, fileName, storageKey, accepted.width, accepted.height, original);
  const remember = env.DB.prepare(
    `INSERT INTO idempotency_keys (user_id, idem_key, request_hash, status, response, created_at)
     SELECT ?, ?, ?, CASE WHEN changes() > 0 THEN ? END, ?, ${NOW}`,
  ).bind(userId, key, hash, 201, JSON.stringify(body));
  try {
    await env.DB.batch([dropExpired, insert, remember]);
  } catch (error) {
    // The same upload sent twice at once: the second key insert fails and its batch is undone; answer with the first.
    if (/UNIQUE constraint failed: idempotency_keys/.test(String(error))) {
      const first = await replay(userId, key, hash);
      if (first) return first;
    }
    throw error;
  }
  return json(201, body);
}

/** Answers like the Express error handler: { error, code, ...extra }, 500 for anything unexpected. */
export async function handleUpload(request: Request, pathname: string): Promise<Response> {
  const spec = KINDS[pathname];
  try {
    if (!spec) throw new ApiError(404, "NOT_FOUND", "없는 API 주소입니다.");
    return await upload(request, pathname, spec);
  } catch (error) {
    if (error instanceof ApiError) return json(error.status, { error: error.message, code: error.code, ...error.extra });
    console.error(error);
    return json(500, { error: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.", code: "INTERNAL" });
  }
}
