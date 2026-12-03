// Same write sent twice → saved once (button_action.md 0절 "쓰기 중복 방지").
// 1. `idempotent` (route middleware) reads the Idempotency-Key. If this user already used the key in the last 24 hours,
//    it answers with the stored first answer and the route never runs; the same key with another body is a 409.
// 2. The route saves with `saveOnce`, which sends its writes and the key record in one D1 batch, so either both are
//    saved or neither is (D1 has no BEGIN/COMMIT; a batch is all-or-nothing).
import type { RequestHandler, Response } from "express";
import { env } from "cloudflare:workers";
import { ApiError } from "./errors";
import { okBody, type OkOptions } from "./response";
import { IDEMPOTENCY_TTL_HOURS, parseIdempotencyKey, requestHash } from "./request-guards";

interface PendingKey {
  userId: string;
  key: string;
  hash: string;
}

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
/** Rows created before this are expired; the hourly clean-up deletes them (scheduled.ts). */
const CUTOFF = `strftime('%Y-%m-%dT%H:%M:%fZ','now','-' || ? || ' hours')`;

/** Answers with the stored first answer when the key was already used. Returns true when it answered. */
async function replay(res: Response, { userId, key, hash }: PendingKey): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT request_hash, status, response FROM idempotency_keys WHERE user_id = ? AND idem_key = ? AND created_at > ${CUTOFF}`,
  )
    .bind(userId, key, IDEMPOTENCY_TTL_HOURS)
    .first<{ request_hash: string; status: number; response: string }>();
  if (!row) return false;
  if (row.request_hash !== hash) {
    throw new ApiError(409, "CONFLICT", "같은 Idempotency-Key로 다른 내용을 보냈어요. 새 키로 다시 보내 주세요.");
  }
  res.status(row.status).set("Idempotent-Replayed", "true").type("application/json").send(row.response);
  return true;
}

/** Put on every write route after the login middleware: router.put("/drafts/:id", idempotent, handler). */
export const idempotent: RequestHandler = async (req, res, next) => {
  const userId: string | undefined = res.locals.userId;
  if (!userId) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  const pending: PendingKey = {
    userId,
    key: parseIdempotencyKey(req.get("Idempotency-Key")),
    hash: await requestHash(req.method, req.originalUrl, req.body),
  };
  if (await replay(res, pending)) return;
  res.locals.idempotency = pending;
  next();
};

/**
 * Runs the route's writes and records the key in one batch, then answers like ok().
 * The key is recorded only when the last write changed a row (SQLite changes()), so a write that matched nothing
 * (someone else's post, stale revision) is not remembered and the route can answer 404/409 itself.
 * Returns false when the last write changed nothing; nothing was sent then.
 */
export async function saveOnce<T>(res: Response, writes: D1PreparedStatement[], data: T, options: OkOptions = {}): Promise<boolean> {
  const pending: PendingKey | undefined = res.locals.idempotency;
  if (!pending) throw new Error("saveOnce needs the idempotent middleware on this route");
  if (writes.length === 0) throw new Error("saveOnce needs at least one write");

  const status = options.status ?? 200;
  const body = okBody(data, options);
  const dropExpired = env.DB.prepare(`DELETE FROM idempotency_keys WHERE user_id = ? AND idem_key = ? AND created_at <= ${CUTOFF}`)
    .bind(pending.userId, pending.key, IDEMPOTENCY_TTL_HOURS);
  const remember = env.DB.prepare(
    `INSERT INTO idempotency_keys (user_id, idem_key, request_hash, status, response, created_at) SELECT ?, ?, ?, ?, ?, ${NOW} WHERE changes() > 0`,
  ).bind(pending.userId, pending.key, pending.hash, status, JSON.stringify(body));

  let results: D1Result[];
  try {
    results = await env.DB.batch([dropExpired, ...writes, remember]);
  } catch (error) {
    // Two copies of the same request at once: the second key insert fails, so its whole batch is rolled back.
    // By now the first one is stored; answer with it.
    if (/UNIQUE constraint failed: idempotency_keys/.test(String(error)) && (await replay(res, pending))) return true;
    throw error;
  }
  const lastWrite = results[results.length - 2];
  if (!lastWrite.meta.changes) return false;
  res.status(status).json(body);
  return true;
}

/** Deletes keys older than 24 hours (공동작업규칙 4절 "중복 저장 키 정리"). Called by the hourly Cron Trigger. */
export async function deleteExpiredKeys(db: D1Database): Promise<number> {
  const result = await db.prepare(`DELETE FROM idempotency_keys WHERE created_at <= ${CUTOFF}`).bind(IDEMPOTENCY_TTL_HOURS).run();
  return result.meta.changes;
}
