// 공용 신고 API (명세 (2)-필수2 "댓글 신고", button_action.md 8-2). reportsRouter is mounted at /api/reports
// (signed-in members) and adminReportsRouter at /api/admin/reports (role=admin, requireAdmin). One table for every target.
// 글·댓글(#168)·문장 의견(#622)·대화방·대화 메시지를 받는다. 대화 신고는 그 방에 있는 사람만 할 수 있다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PostVisibility } from "@api/posts";
import type { AdminReportDetail, AdminReportPage, CreatedReport, ReportTargetType } from "@api/reports";
import { requireAdmin, requireUser } from "../http/auth";
import { decodeCursor } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { adminLog, pushRoomUpdated } from "./dm";
import { canRead, neighborColumns, type NeighborFlags } from "./posts-schema";
import {
  CreateReportBody,
  KIND_TYPES,
  REPORT_COLUMNS,
  REPORT_FROM,
  REPORT_PAGE_SIZE,
  ReportListQuery,
  ResolveBody,
  alreadyResolved,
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

/** The room (and, for a message, its sender) of a 대화 report; someone outside the room gets the same 404 as no room. */
async function checkDmTarget(me: string, body: CreateReportInput): Promise<void> {
  const row =
    body.targetType === "dm_room"
      ? await env.DB.prepare("SELECT NULL AS sender_id, user_a_id, user_b_id FROM dm_rooms WHERE id = ?").bind(body.targetId)
          .first<{ sender_id: null; user_a_id: string; user_b_id: string }>()
      : await env.DB.prepare(
          "SELECT m.sender_id, r.user_a_id, r.user_b_id FROM dm_messages m JOIN dm_rooms r ON r.id = m.room_id WHERE m.id = ?",
        )
          .bind(body.targetId)
          .first<{ sender_id: string; user_a_id: string; user_b_id: string }>();
  if (!row || (row.user_a_id !== me && row.user_b_id !== me)) throw reportTargetNotFound(body.targetType);
  if (row.sender_id === me) throw ownTarget(body.targetType);
}

async function checkTarget(me: string, body: CreateReportInput): Promise<void> {
  if (body.targetType === "dm_room" || body.targetType === "dm_message") return checkDmTarget(me, body);
  const target =
    body.targetType === "comment" || body.targetType === "opinion"
      ? await env.DB.prepare(
          `SELECT c.user_id AS writer, p.author_id, p.visibility, ${neighborColumns("p")} FROM ${body.targetType === "opinion" ? "post_opinions" : "comments"} c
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

/** How a target type is stored: the column's CHECK has no 'opinion', so 0047 added is_opinion. */
const stored = (type: ReportTargetType) => (type === "opinion" ? { type: "comment", opinion: 1 } : { type, opinion: 0 });

/** My report on this target that is still pending, if any. */
const pendingReport = (me: string, body: CreateReportInput) =>
  env.DB.prepare("SELECT id, status FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'")
    .bind(me, stored(body.targetType).type, body.targetId)
    .first<CreatedReport>();

/** 신고하기. The person reported is never told. The same pending report again → that report (200), not a second one. */
reportsRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const body = parseInput(CreateReportBody, req.body ?? {});
  await checkTarget(me, body);
  const existing = await pendingReport(me, body);
  if (existing) return ok(res, existing);
  const data: CreatedReport = { id: crypto.randomUUID(), status: "pending" };
  const { type, opinion } = stored(body.targetType);
  try {
    await saveOnce(
      res,
      [
        env.DB.prepare("INSERT INTO reports (id, reporter_id, target_type, target_id, reason, detail, is_opinion) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
          data.id,
          me,
          type,
          body.targetId,
          body.reason,
          body.detail,
          opinion,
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

/** 신고 목록, newest first. kind = 글 · 댓글 · 대화 탭. user = reports about this person's things (posts, comments, messages, rooms). */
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
  if (query.kind) {
    const types = KIND_TYPES[query.kind];
    where.push(`r.target_type IN (${types.map(() => "?").join(", ")})`);
    binds.push(...types);
  }
  if (query.status) {
    where.push("r.status = ?");
    binds.push(query.status);
  }
  if (query.user) {
    where.push("r.owner_id = ?");
    binds.push(query.user);
  }
  if (cursor) {
    where.push("(r.created_at, r.id) < (?, ?)");
    binds.push(cursor.at, cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT ${REPORT_COLUMNS} ${REPORT_FROM} ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY r.created_at DESC, r.id DESC LIMIT ?`,
  )
    .bind(...binds, REPORT_PAGE_SIZE + 1)
    .all<ReportRow>();
  const { items, nextCursor } = toReportPage(results);
  const data: AdminReportPage = { items };
  ok(res, data, { nextCursor });
});

async function loadReport(id: string): Promise<ReportRow> {
  const row = await env.DB.prepare(`SELECT ${REPORT_COLUMNS} ${REPORT_FROM} WHERE r.id = ?`).bind(id).first<ReportRow>();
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
  } else if (row.target_type === "opinion") {
    // A reply shows the sentence of the opinion it hangs under.
    const opinion = await env.DB.prepare(
      `SELECT o.id, o.post_id, o.user_id, o.text, o.deleted_at, p.title,
              CASE WHEN o.parent_id IS NULL THEN o.quote ELSE (SELECT quote FROM post_opinions WHERE id = o.parent_id) END AS quote
         FROM post_opinions o LEFT JOIN posts p ON p.id = o.post_id WHERE o.id = ?`,
    )
      .bind(row.target_id)
      .first<{ id: string; post_id: string; user_id: string; text: string; deleted_at: string | null; title: string | null; quote: string | null }>();
    if (opinion) {
      target = {
        kind: "opinion",
        opinionId: opinion.id,
        postId: opinion.post_id,
        postTitle: opinion.title,
        authorId: opinion.user_id,
        quote: opinion.quote,
        text: opinion.text,
        deleted: opinion.deleted_at !== null,
      };
    }
  } else if (row.target_type === "dm_message") {
    const message = await env.DB.prepare("SELECT id, room_id, sender_id, kind, body, post_id, created_at FROM dm_messages WHERE id = ?")
      .bind(row.target_id)
      .first<{ id: string; room_id: string; sender_id: string; kind: string; body: string; post_id: string | null; created_at: string }>();
    if (message) {
      target = {
        kind: "dm_message",
        messageId: message.id,
        roomId: message.room_id,
        authorId: message.sender_id,
        text: message.body,
        sharedPostId: message.post_id,
        sentAt: message.created_at,
      };
    }
  } else {
    const room = await env.DB.prepare("SELECT id, user_a_id, user_b_id, admin_blocked FROM dm_rooms WHERE id = ?")
      .bind(row.target_id)
      .first<{ id: string; user_a_id: string; user_b_id: string; admin_blocked: number }>();
    if (room) target = { kind: "dm_room", roomId: room.id, users: [room.user_a_id, room.user_b_id], blocked: room.admin_blocked === 1 };
  }
  const data: AdminReportDetail = { report: toReport(row), target };
  ok(res, data);
});

/**
 * 기각(dismiss) 또는 조치(act). 대화 신고의 조치는 그 대화방을 운영자 차단한다(대화 관리의 차단과 같다, dm_admin_log에 남는다).
 * 조치: 글 → 비공개로 바꾼다(revision + 1, so an editor open on the old revision gets 409).
 * 댓글 → 지운다: deleted_at, deleted_by = the admin, the same columns as DELETE /api/comments/:id (8-13). By comment id
 * only, without looking at the post again: a post made private or trashed after the report is no reason to keep the
 * comment, and DELETE /api/comments/:id answers 404 there even for an admin (#148), so this is the way to hide it (#168).
 * 문장 의견 → 지운다, the same way (#622).
 * Something already private or deleted stays as it is; only the report is resolved.
 */
adminReportsRouter.post("/:id/resolve", idempotent, async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const id = parseReportId(String(req.params.id));
  const { action, reason } = parseInput(ResolveBody, req.body ?? {});
  const row = await loadReport(id);
  if (row.status !== "pending") throw alreadyResolved();
  const isDm = row.target_type === "dm_room" || row.target_type === "dm_message";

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
  if (action === "act" && (row.target_type === "comment" || row.target_type === "opinion")) {
    const table = row.target_type === "opinion" ? "post_opinions" : "comments";
    writes.push(env.DB.prepare(`UPDATE ${table} SET deleted_at = ${NOW}, deleted_by = ? WHERE id = ? AND deleted_at IS NULL`).bind(admin, row.target_id));
  }
  // 대화: the room is gone (deleted by an admin) → only the report is resolved. The log line goes with either choice.
  const room = isDm && row.room_id
    ? await env.DB.prepare("SELECT user_a_id, user_b_id FROM dm_rooms WHERE id = ?").bind(row.room_id).first<{ user_a_id: string; user_b_id: string }>()
    : null;
  if (room && row.room_id) {
    writes.push(adminLog(admin, row.room_id, action === "act" ? "report_act" : "report_dismiss", reason));
    if (action === "act") writes.push(env.DB.prepare("UPDATE dm_rooms SET admin_blocked = 1 WHERE id = ?").bind(row.room_id));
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
  if (room && action === "act") pushRoomUpdated(room.user_a_id, room.user_b_id);
});
