// 운영자 글 관리 (api/admin-posts.ts). Mounted at /api/admin/posts. Admins only (requireAdmin: 401 signed out, 403 not an admin).
// 숨기기는 신고 처리의 "조치"(reports.ts resolve)와 같은 변경이다: 비공개 + 운영자 잠금(0007). 숨김 풀기는 잠금만 푼다.
// 원래 공개 범위는 남아 있지 않아서 글은 비공개로 남고, 작성자가 다시 공개할 수 있게 된다.
// 예약 발행(/scheduled): 회원들이 걸어 둔 예약 글을 보고, 사유를 적어 골라서 취소한다(글은 임시저장으로 남음, 0038 기록 + 작성자에게 쪽지).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { AdminPostSummary, AdminScheduledPage, CancelSchedulesResult } from "@api/admin-posts";
import { requireAdmin } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseInput } from "../http/validate";
import { ok } from "../http/response";
import { parsePostId } from "./posts-schema";
import {
  ADMIN_POSTS_PAGE_SIZE,
  ADMIN_POST_COLUMNS,
  CancelSchedulesBody,
  SCHEDULED,
  SCHEDULED_COLUMNS,
  SCHEDULED_FROM,
  cancelNote,
  nothingToCancel,
  parseScheduledQuery,
  scheduledNotFound,
  toScheduledDetail,
  toScheduledPost,
  type ScheduledRow,
  LISTED,
  MATCHES,
  TAB_SQL,
  adminPostNotFound,
  kstTodayStart,
  parseAdminPostsQuery,
  toAdminPost,
  toAdminPostPage,
  type AdminPostRow,
} from "./admin-posts-schema";

export const adminPostsRouter = Router();

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const FROM = "FROM posts p LEFT JOIN users u ON u.id = p.author_id";

/** 콘솔 위 숫자 3칸: 처리 안 된 신고 · 운영자가 숨긴 글 · 오늘 발행한 글. */
adminPostsRouter.get("/summary", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const row = await env.DB.prepare(
    `SELECT (SELECT count(*) FROM reports WHERE status = 'pending') AS open_reports,
            (SELECT count(*) FROM posts p WHERE ${LISTED} AND p.admin_locked = 1) AS locked_posts,
            (SELECT count(*) FROM posts p WHERE ${LISTED} AND p.published_at >= ?) AS today_posts`,
  )
    .bind(kstTodayStart(new Date()))
    .first<{ open_reports: number; locked_posts: number; today_posts: number }>();
  const data: AdminPostSummary = { openReports: row?.open_reports ?? 0, lockedPosts: row?.locked_posts ?? 0, todayPosts: row?.today_posts ?? 0 };
  ok(res, data);
});

/** 글 목록: newest published first, 20 a page. */
adminPostsRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const { tab, q, page } = parseAdminPostsQuery(req.query);
  const where = `${LISTED} AND ${TAB_SQL[tab]}${q === undefined ? "" : ` AND ${MATCHES}`}`;
  const values = q === undefined ? [] : [q, q, q];
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n ${FROM} WHERE ${where}`).bind(...values),
    env.DB.prepare(`SELECT ${ADMIN_POST_COLUMNS} ${FROM} WHERE ${where} ORDER BY p.published_at DESC, p.id DESC LIMIT ? OFFSET ?`).bind(
      ...values,
      ADMIN_POSTS_PAGE_SIZE,
      (page - 1) * ADMIN_POSTS_PAGE_SIZE,
    ),
  ]);
  const total = (count?.results as { n: number }[] | undefined)?.[0]?.n ?? 0;
  ok(res, toAdminPostPage((rows?.results ?? []) as AdminPostRow[], total, page));
});

/** 예약 발행 목록: 예약 시각이 가까운 것부터 20개씩. */
adminPostsRouter.get("/scheduled", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const page = parseScheduledQuery(req.query);
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM posts p WHERE ${SCHEDULED}`),
    env.DB.prepare(`SELECT ${SCHEDULED_COLUMNS} ${SCHEDULED_FROM} WHERE ${SCHEDULED} ORDER BY p.publish_at, p.id LIMIT ? OFFSET ?`).bind(
      ADMIN_POSTS_PAGE_SIZE,
      (page - 1) * ADMIN_POSTS_PAGE_SIZE,
    ),
  ]);
  const data: AdminScheduledPage = {
    items: ((rows?.results ?? []) as ScheduledRow[]).map(toScheduledPost),
    total: (count?.results as { n: number }[] | undefined)?.[0]?.n ?? 0,
    page,
    pageSize: ADMIN_POSTS_PAGE_SIZE,
  };
  ok(res, data);
});

/** 예약 글 하나와 본문. */
adminPostsRouter.get("/scheduled/:id", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const id = parsePostId(String(req.params.id), scheduledNotFound);
  const row = await env.DB.prepare(`SELECT ${SCHEDULED_COLUMNS}, p.content ${SCHEDULED_FROM} WHERE p.id = ? AND ${SCHEDULED}`).bind(id).first<ScheduledRow>();
  if (!row) throw scheduledNotFound();
  ok(res, toScheduledDetail(row));
});

/**
 * 고른 글의 예약 취소. 글마다 기록(0038)과 작성자 쪽지(0037)를 남기고 publish_at을 비운다. 마지막 UPDATE가 한 줄도 못 바꾸면
 * (그 사이 모두 발행·취소됨) 전체를 되돌리고 404. 예약 작업(scheduled-publish.ts)도 publish_at을 보고 발행하므로 같이 막힌다.
 */
adminPostsRouter.post("/scheduled/cancel", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { ids, reason } = parseInput(CancelSchedulesBody, req.body ?? {});
  const list = JSON.stringify(ids);
  const found = await env.DB.prepare(`SELECT p.id, p.title, p.author_id, p.publish_at FROM posts p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${SCHEDULED}`)
    .bind(list)
    .all<{ id: string; title: string; author_id: string; publish_at: string }>();
  const rows = found.results ?? [];
  if (rows.length === 0) throw nothingToCancel();
  const now = new Date().toISOString();
  const writes = rows.flatMap((r) => {
    const note = cancelNote(r.title, r.publish_at, reason);
    const noteId = crypto.randomUUID();
    return [
      env.DB.prepare("INSERT INTO post_schedule_cancels (id, post_id, author_id, admin_id, title, publish_at, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
        crypto.randomUUID(), r.id, r.author_id, me, r.title, r.publish_at, reason, now,
      ),
      env.DB.prepare("INSERT INTO operator_notes (id, sender_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(noteId, me, note.title, note.body, now),
      env.DB.prepare("INSERT INTO operator_note_recipients (note_id, user_id) VALUES (?, ?)").bind(noteId, r.author_id),
    ];
  });
  writes.push(
    env.DB.prepare(`UPDATE posts SET publish_at = NULL, revision = revision + 1, updated_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND status = 'DRAFT' AND publish_at IS NOT NULL AND deleted_at IS NULL`).bind(
      now,
      JSON.stringify(rows.map((r) => r.id)),
    ),
  );
  const data: CancelSchedulesResult = { canceled: rows.map((r) => r.id) };
  if (await saveOnce(res, writes, data)) return;
  throw nothingToCancel();
});

const findPost = (id: string) => env.DB.prepare(`SELECT ${ADMIN_POST_COLUMNS} ${FROM} WHERE p.id = ? AND ${LISTED}`).bind(id).first<AdminPostRow>();

/** 숨기기 / 숨김 풀기. Already in that state changes nothing (200, the row as it is). */
async function setLocked(id: string, locked: boolean) {
  const lock = `UPDATE posts SET visibility = 'private', admin_locked = 1, revision = revision + 1, updated_at = ${NOW}
       WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND kind = 'post' AND (visibility <> 'private' OR admin_locked = 0)`;
  const unlock = `UPDATE posts SET admin_locked = 0, revision = revision + 1, updated_at = ${NOW}
       WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND kind = 'post' AND admin_locked = 1`;
  await env.DB.prepare(locked ? lock : unlock).bind(id).run();
  const row = await findPost(id);
  if (!row) throw adminPostNotFound();
  return toAdminPost(row);
}

adminPostsRouter.post("/:id/hide", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  ok(res, await setLocked(parsePostId(String(req.params.id), adminPostNotFound), true));
});

adminPostsRouter.post("/:id/unhide", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  ok(res, await setLocked(parsePostId(String(req.params.id), adminPostNotFound), false));
});
