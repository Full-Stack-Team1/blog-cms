// 사진 올리기 POST /api/media/images (button_action.md 3-1, #125), handled before Express.
// Through Express a 10MB upload spent 150–440ms CPU reading and parsing the body (free plan: 10ms per request), so
// index.ts sends this one path here and the Workers Request is read natively with request.formData().
// 팀장님 2026-12-07: "업로드 경로만 Express 밖으로, 바이트 검사(media-image.ts)는 그대로".
// Express is skipped, so the request entrance (button_action.md 0절) is repeated here in the same order with the same
// answers: same origin (403) → login cookie → rate limit (429) → sign-in required (401) → this route.
// Shared files (http/) are not changed; their Workers-free helpers are reused, and the Idempotency-Key SQL mirrors
// http/idempotency.ts (keep the two the same).
import { env } from "cloudflare:workers";
import type { UploadedImage } from "@api/media";
import { ApiError } from "../http/errors";
import { okBody } from "../http/response";
import { IDEMPOTENCY_TTL_HOURS, parseIdempotencyKey, requestHash } from "../http/request-guards";
import { sessionFromCookie, usableSecret } from "./auth-jwt";
import { IMAGE_MAX_BYTES, IMAGE_MESSAGES, checkImage, cleanFileName, storageName } from "./media-image";

export const UPLOAD_PATH = "/api/media/images";

/** The multipart wrapper (boundaries, part headers) on top of one 10MB photo. */
const MULTIPART_OVERHEAD = 64 * 1024;
const BODY_MAX = IMAGE_MAX_BYTES + MULTIPART_OVERHEAD;
/** Bytes from each end of the file that go into the Idempotency-Key fingerprint. */
const FINGERPRINT_EDGE = 64 * 1024;

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const CUTOFF = `strftime('%Y-%m-%dT%H:%M:%fZ','now','-' || ? || ' hours')`;

const invalid = (reason: keyof typeof IMAGE_MESSAGES) => new ApiError(400, "VALIDATION_FAILED", IMAGE_MESSAGES[reason]);
const tooLarge = () => new ApiError(413, "PAYLOAD_TOO_LARGE", IMAGE_MESSAGES.tooLarge);
const notMultipart = () => new ApiError(400, "VALIDATION_FAILED", "사진을 multipart/form-data의 file 칸으로 보내 주세요.");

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

async function upload(request: Request): Promise<Response> {
  checkOrigin(request);
  // Read like auth-session.ts: JWT_SECRET is in the generated Env type only where /.dev.vars exists, so `pnpm check`
  // on a checkout without it would fail on env.JWT_SECRET (#129 review).
  const secret = usableSecret((env as unknown as Record<string, unknown>).JWT_SECRET);
  const user = await sessionFromCookie(request.headers.get("cookie") ?? undefined, secret);
  await checkRate(request, user?.userId);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  const userId = user.userId;

  // 413 from Content-Length before a byte of the body is read; the file size is checked again below.
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > BODY_MAX) throw tooLarge();
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) throw notMultipart();
  const key = parseIdempotencyKey(request.headers.get("idempotency-key") ?? undefined);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw notMultipart();
  }
  const file = form.get("file");
  if (file === null || typeof file === "string") throw new ApiError(400, "VALIDATION_FAILED", "사진을 file 칸으로 보내 주세요.");
  const fileName = cleanFileName(file.name);
  if (fileName === undefined) throw invalid("fileName");
  if (file.size > IMAGE_MAX_BYTES) throw tooLarge();
  if (file.size === 0) throw invalid("broken");
  const bytes = new Uint8Array(await file.arrayBuffer());

  // The multipart boundary changes on every send, so the fingerprint is the file, not the raw body. Hashing all 10MB
  // cost tens of ms of CPU, so it is the name, the size and the first and last 64KB: enough to tell a retry of the
  // same photo from another photo sent with the same key (which is already a client bug).
  const name = new TextEncoder().encode(`${fileName}\n${bytes.length}\n`);
  const digest = await crypto.subtle.digest("SHA-256", await new Blob([name, bytes.subarray(0, FINGERPRINT_EDGE), bytes.subarray(-FINGERPRINT_EDGE)]).arrayBuffer());
  const fileHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const hash = await requestHash("POST", UPLOAD_PATH, { file: fileHash });
  const replayed = await replay(userId, key, hash);
  if (replayed) return replayed;

  const checked = checkImage(bytes);
  if (!checked.ok) throw invalid(checked.reason);

  // R2 first, so a media row never points at a missing object; an object whose row failed is left for the clean-up job.
  const id = crypto.randomUUID();
  const storageKey = `editor-media/${userId}/${id}-${storageName(fileName)}`;
  await env.MEDIA.put(storageKey, checked.bytes, { httpMetadata: { contentType: checked.mime } });

  const data: UploadedImage = { id, width: checked.width, height: checked.height };
  const body = okBody(data);
  const dropExpired = env.DB.prepare(`DELETE FROM idempotency_keys WHERE user_id = ? AND idem_key = ? AND created_at <= ${CUTOFF}`)
    .bind(userId, key, IDEMPOTENCY_TTL_HOURS);
  const insert = env.DB.prepare(
    `INSERT INTO media (id, owner_id, kind, mime, bytes, file_name, storage_key, width, height)
     VALUES (?, ?, 'IMAGE', ?, ?, ?, ?, ?, ?)`,
  ).bind(id, userId, checked.mime, checked.bytes.length, fileName, storageKey, checked.width, checked.height);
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
export async function handleImageUpload(request: Request): Promise<Response> {
  try {
    return await upload(request);
  } catch (error) {
    if (error instanceof ApiError) return json(error.status, { error: error.message, code: error.code, ...error.extra });
    console.error(error);
    return json(500, { error: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.", code: "INTERNAL" });
  }
}
