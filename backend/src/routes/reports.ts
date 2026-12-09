// 공용 신고 API (명세 (2)-필수2 "댓글 신고", button_action.md 8-2). reportsRouter is mounted at /api/reports
// (signed-in members) and adminReportsRouter at /api/admin/reports (role=admin, requireAdmin). One table for every target.
// Posts and comments (#168) are taken. 1:1 대화 answers 400 (notOpenYet) until that feature plugs in.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PostVisibility } from "@api/posts";
import type { AdminReportDetail, AdminReportPage, CreatedReport } from "@api/reports";
import { requireAdmin, requireUser } from "../http/auth";
import { decodeCursor } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { canRead, neighborColumns, type NeighborFlags } from "./posts-schema";
import {
  CreateReportBody,
  REPORT_COLUMNS,
  REPORT_PAGE_SIZE,
  ReportListQuery,
  ResolveBody,
  alreadyResolved,
  isOpenTarget,
  notOpenYet,
  ownTarget,
  parseReportId,
  reportNotFound,
  reportTargetNotFound,
  toReport,
  toReportPage,
  type CreateReportInput,
  type ReportRow,
} from "./reports-schema";

export const reportsRouter = Router();
export const adminReportsRouter = Router();

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/**
 * The target must be something the reporter can see (8-1: someone else's private or trashed post is the same 404 as a
 * missing one) and not their own. A comment is checked as comments.ts findComment does: not deleted, on a published,
 * untrashed post the reporter can read. Replies and comments on a post with comments closed can be reported too.
 */
/** The reported post (or the comment's post) with the neighbour columns canRead needs (#245). */
type TargetPost = { writer: string; author_id: string; visibility: PostVisibility } & NeighborFlags;

async function checkTarget(me: string, body: CreateReportInput): Promise<void> {
  if (!isOpenTarget(body.targetType)) throw notOpenYet(body.targetType);
  const target =
    body.targetType === "comment"
      ? await env.DB.prepare(
          `SELECT c.user_id AS writer, p.author_id, p.visibility, ${neighborColumns("p")} FROM comments c
             JOIN posts p ON p.id = c.post_id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
            WHERE c.id = ? AND c.deleted_at IS NULL`,
        )
          .bind(me, me, body.targetId)
          .first<TargetPost>()
      : await env.DB.prepare(
          `SELECT author_id AS writer, author_id, visibility, ${neighborColumns("posts")}
             FROM posts WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL`,
        )
          .bind(me, me, body.targetId)
          .first<TargetPost>();
  if (!target || !canRead(target, me, false)) throw reportTargetNotFound(body.targetType);
  if (target.writer === me) throw ownTarget(body.targetType);
}

/** My report on this target that is still pending, if any. */
const pendingReport = (me: string, body: CreateReportInput) =>
  env.DB.prepare("SELECT id, status FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'")
    .bind(me, body.targetType, body.targetId)
    .first<CreatedReport>();

/** 신고하기. The person reported is never told. The same pending report again → that report (200), not a second one. */
reportsRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const body = parseInput(CreateReportBody, req.body ?? {});
  await checkTarget(me, body);
  const existing = await pendingReport(me, body);
  if (existing) return ok(res, existing);
  const data: CreatedReport = { id: crypto.randomUUID(), status: "pending" };
  try {
    await saveOnce(
      res,
      [
        env.DB.prepare("INSERT INTO reports (id, reporter_id, target_type, target_id, reason, detail) VALUES (?, ?, ?, ?, ?, ?)").bind(
          data.id,
          me,
          body.targetType,
          body.targetId,
          body.reason,
          body.detail,
        ),
      ],
      data,
      { status: 201 },
    );
  } catch (error) {
    // The same report sent twice at once: the second insert hits reports_once; answer with the first one.
    if (!/UNIQUE constraint failed: reports/.test(String(error))) throw error;
    const first = await pendingReport(me, body);
    if (!first) throw error;
    ok(res, first);
  }
});

/* ---------- 관리자 ---------- */

/** 신고 목록, newest first. user = reports about this person's things (their posts and their comments). */
adminReportsRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  const query = parseInput(ReportListQuery, req.query);
  const cursor = decodeCursor(query.cursor);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (query.targetType) {
    where.push("r.target_type = ?");
    binds.push(query.targetType);
  }
  if (query.status) {
    where.push("r.status = ?");
    binds.push(query.status);
  }
  if (query.user) {
    where.push(`((r.target_type = 'post' AND EXISTS (SELECT 1 FROM posts p WHERE p.id = r.target_id AND p.author_id = ?))
      OR (r.target_type = 'comment' AND EXISTS (SELECT 1 FROM comments c WHERE c.id = r.target_id AND c.user_id = ?)))`);
    binds.push(query.user, query.user);
  }
  if (cursor) {
    where.push("(r.created_at, r.id) < (?, ?)");
    binds.push(cursor.at, cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT ${REPORT_COLUMNS} FROM reports r ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY r.created_at DESC, r.id DESC LIMIT ?`,
  )
    .bind(...binds, REPORT_PAGE_SIZE + 1)
    .all<ReportRow>();
  const { items, nextCursor } = toReportPage(results);
  const data: AdminReportPage = { items };
  ok(res, data, { nextCursor });
});

async function loadReport(id: string): Promise<ReportRow> {
  const row = await env.DB.prepare(`SELECT ${REPORT_COLUMNS} FROM reports r WHERE r.id = ?`).bind(id).first<ReportRow>();
  if (!row) throw reportNotFound();
  return row;
}

/**
 * 신고 상세: the report and what was reported, even if it was made private, trashed or deleted since. A deleted comment
 * still shows its text: the row keeps it (8-13), and the admin needs it to judge the report.
 */
adminReportsRouter.get("/:id", async (req, res) => {
  await requireAdmin(res, env.DB);
  const row = await loadReport(parseReportId(String(req.params.id)));
  let target: AdminReportDetail["target"] = { kind: "missing" };
  if (row.target_type === "post") {
    const post = await env.DB.prepare("SELECT id, title, author_id, visibility, deleted_at FROM posts WHERE id = ?")
      .bind(row.target_id)
      .first<{ id: string; title: string; author_id: string; visibility: string; deleted_at: string | null }>();
    if (post) {
      target = { kind: "post", postId: post.id, title: post.title, authorId: post.author_id, visibility: post.visibility, deleted: post.deleted_at !== null };
    }
  } else if (row.target_type === "comment") {
    const comment = await env.DB.prepare(
      `SELECT c.id, c.post_id, c.user_id, c.text, c.deleted_at, p.title FROM comments c LEFT JOIN posts p ON p.id = c.post_id WHERE c.id = ?`,
    )
      .bind(row.target_id)
      .first<{ id: string; post_id: string; user_id: string; text: string; deleted_at: string | null; title: string | null }>();
    if (comment) {
      target = {
        kind: "comment",
        commentId: comment.id,
        postId: comment.post_id,
        postTitle: comment.title,
        authorId: comment.user_id,
        text: comment.text,
        deleted: comment.deleted_at !== null,
      };
    }
  }
  const data: AdminReportDetail = { report: toReport(row), target };
  ok(res, data);
});

/**
 * 기각(dismiss) 또는 조치(act). 조치: 글 → 비공개로 바꾼다(revision + 1, so an editor open on the old revision gets 409).
 * 댓글 → 지운다: deleted_at, deleted_by = the admin, the same columns as DELETE /api/comments/:id (8-13). By comment id
 * only, without looking at the post again: a post made private or trashed after the report is no reason to keep the
 * comment, and DELETE /api/comments/:id answers 404 there even for an admin (#148), so this is the way to hide it (#168).
 * Something already private or deleted stays as it is; only the report is resolved.
 */
adminReportsRouter.post("/:id/resolve", idempotent, async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const id = parseReportId(String(req.params.id));
  const { action, reason } = parseInput(ResolveBody, req.body ?? {});
  const row = await loadReport(id);
  if (row.status !== "pending") throw alreadyResolved();
  if (action === "act" && !isOpenTarget(row.target_type)) throw notOpenYet(row.target_type);

  const writes: D1PreparedStatement[] = [];
  // 글 조치: 비공개로 바꾸고 관리자 잠금(#190, 0007). 작성자는 이 글을 다시 공개할 수 없다(posts.ts 403). 이미 비공개였던 글도 잠근다.
  if (action === "act" && row.target_type === "post") {
    writes.push(
      env.DB.prepare(`UPDATE posts SET visibility = 'private', admin_locked = 1, revision = revision + 1, updated_at = ${NOW}
          WHERE id = ? AND (visibility <> 'private' OR admin_locked = 0)`).bind(
        row.target_id,
      ),
    );
  }
  if (action === "act" && row.target_type === "comment") {
    writes.push(env.DB.prepare(`UPDATE comments SET deleted_at = ${NOW}, deleted_by = ? WHERE id = ? AND deleted_at IS NULL`).bind(admin, row.target_id));
  }
  // Last: the report itself. Another admin handling it a moment earlier makes this change nothing → 409.
  writes.push(
    env.DB.prepare(`UPDATE reports SET status = ?, resolved_by = ?, resolved_at = ${NOW}, resolve_reason = ? WHERE id = ? AND status = 'pending'`).bind(
      action === "act" ? "resolved" : "dismissed",
      admin,
      reason,
      row.id,
    ),
  );
  if (!(await saveOnce(res, writes, null))) throw alreadyResolved();
});
