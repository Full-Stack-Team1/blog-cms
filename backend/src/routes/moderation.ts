// 운영자 댓글 관리·금칙어 (api/admin-moderation.ts, #436, button_action.md 10-10·10-11). 가져온 코드의 리뷰 관리·금칙어 화면을
// 지우고 블로그에 맞게 새로 만들었다. refuseBanned는 댓글·방명록·글 발행·문의하기가 저장 전에 부른다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { AdminCommentKind } from "@api/admin-moderation";
import { requireAdmin } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { forgetMemo, memo } from "../http/memo";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { parsePage } from "./issues-schema";
import {
  ADMIN_COMMENTS_PAGE_SIZE, BannedWordsBody, bannedWordUsed, commentGone, findBanned, likePattern, parseCommentKey, parseKind, parseQuery,
  parseState, toAdminComment, type AdminCommentRow,
} from "./moderation-schema";

const BANNED_KEY = "banned-words";
const loadBanned = () =>
  memo(BANNED_KEY, 60_000, async () => {
    const { results } = await env.DB.prepare("SELECT word FROM banned_words ORDER BY word").all<{ word: string }>();
    return results.map((r) => r.word);
  });

/** 400 "쓸 수 없는 말이 들어 있어요: X" when any text holds a banned word. */
export async function refuseBanned(...texts: (string | null | undefined)[]): Promise<void> {
  const word = findBanned(await loadBanned(), texts);
  if (word) throw bannedWordUsed(word);
}

export const adminBannedWordsRouter = Router();

adminBannedWordsRouter.get("/", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const { results } = await env.DB.prepare("SELECT word FROM banned_words ORDER BY created_at, word").all<{ word: string }>();
  ok(res, { words: results.map((r) => r.word) });
});

adminBannedWordsRouter.put("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { words } = parseInput(BannedWordsBody, req.body ?? {});
  await env.DB.batch([
    env.DB.prepare("DELETE FROM banned_words"),
    ...words.map((w) => env.DB.prepare("INSERT INTO banned_words (word, created_by) VALUES (?, ?)").bind(w, me)),
  ]);
  forgetMemo(BANNED_KEY);
  ok(res, { words });
});

const SOURCES: Record<AdminCommentKind, { table: string; target: string; targetName: string; join: string }> = {
  comment: { table: "comments", target: "x.post_id", targetName: "p.title", join: "LEFT JOIN posts p ON p.id = x.post_id" },
  guestbook: { table: "guestbook", target: "x.blog_id", targetName: "coalesce(b.nickname, b.login_id)", join: "LEFT JOIN users b ON b.id = x.blog_id" },
};

export const adminCommentsRouter = Router();

adminCommentsRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const kind = parseKind(String(req.query.kind ?? "comment"));
  const state = parseState(req.query.state);
  const q = parseQuery(req.query.q);
  const page = parsePage(req.query.page);
  const s = SOURCES[kind];
  const where = [`x.deleted_at IS ${state === "live" ? "" : "NOT "}NULL`];
  const binds: string[] = [];
  if (q) {
    where.push("(x.text LIKE ? ESCAPE '\\' OR u.nickname LIKE ? ESCAPE '\\' OR u.login_id LIKE ? ESCAPE '\\')");
    binds.push(likePattern(q), likePattern(q), likePattern(q));
  }
  const from = `FROM ${s.table} x LEFT JOIN users u ON u.id = x.user_id ${s.join} LEFT JOIN users d ON d.id = x.deleted_by WHERE ${where.join(" AND ")}`;
  const [rows, total] = await env.DB.batch([
    env.DB.prepare(
      `SELECT x.id, x.text, x.created_at, x.user_id, u.nickname AS author_nickname, u.login_id AS author_login, ${s.target} AS target_id,
         ${s.targetName} AS target_name, x.deleted_at, d.nickname AS deleted_by_nickname, d.login_id AS deleted_by_login
       ${from} ORDER BY ${state === "live" ? "x.created_at" : "x.deleted_at"} DESC, x.id DESC LIMIT ? OFFSET ?`,
    ).bind(...binds, ADMIN_COMMENTS_PAGE_SIZE, (page - 1) * ADMIN_COMMENTS_PAGE_SIZE),
    env.DB.prepare(`SELECT count(*) AS n ${from}`).bind(...binds),
  ]);
  ok(res, {
    items: (rows.results as AdminCommentRow[]).map((r) => toAdminComment(kind, r)),
    total: (total.results[0] as { n: number }).n,
    page,
    pageSize: ADMIN_COMMENTS_PAGE_SIZE,
  });
});

adminCommentsRouter.post("/:kind/:id/delete", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { table } = SOURCES[parseKind(String(req.params.kind))];
  const id = parseCommentKey(String(req.params.id));
  const r = await env.DB.prepare(`UPDATE ${table} SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), deleted_by = ? WHERE id = ? AND deleted_at IS NULL`)
    .bind(me, id).run();
  if (r.meta.changes === 0) throw commentGone();
  ok(res, { ok: true });
});

adminCommentsRouter.post("/:kind/:id/restore", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  const kind = parseKind(String(req.params.kind));
  const id = parseCommentKey(String(req.params.id));
  const r = await env.DB.prepare(
    `UPDATE ${SOURCES[kind].table} SET deleted_at = NULL, deleted_by = NULL${kind === "comment" ? ", spam = NULL" : ""} WHERE id = ? AND deleted_at IS NOT NULL`,
  ).bind(id).run();
  if (r.meta.changes === 0) throw commentGone();
  ok(res, { ok: true });
});
