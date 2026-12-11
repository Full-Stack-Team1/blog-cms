// blog's issue 게시판 (api/issues.ts, #433, button_action.md 8-18·10-7). Bambi-app 공지사항 게시판 규칙을 옮겼다:
// 운영자만 쓰고, 글마다 댓글을 막을 수 있고, 회원은 읽고 허용된 글에만 댓글을 단다. 작성자는 화면에 "운영자"로만 보인다.
// issuesRouter → /api/issues(읽기는 누구나), adminIssuesRouter → /api/admin/issues(관리자만).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { optionalUser, requireAdmin, requireUser } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  ADMIN_ISSUE_PAGE_SIZE, ISSUE_PAGE_SIZE, ISSUE_SUMMARY_COLUMNS, IssueBody, IssueCommentBody,
  commentNotFound, commentsClosed, issueNotFound, notYourComment, parseIssueId, parsePage, toIssueComment, toIssueDetail, toIssueSummary,
  type IssueCommentRow, type IssueDetailRow, type IssueRow,
} from "./issues-schema";

const OPEN = "i.deleted_at IS NULL";

async function listIssues(page: number, size: number) {
  const [rows, total] = await env.DB.batch([
    env.DB.prepare(`SELECT ${ISSUE_SUMMARY_COLUMNS} FROM site_issues i WHERE ${OPEN} ORDER BY i.pinned DESC, i.created_at DESC, i.id DESC LIMIT ? OFFSET ?`)
      .bind(size, (page - 1) * size),
    env.DB.prepare(`SELECT count(*) AS n FROM site_issues i WHERE ${OPEN}`),
  ]);
  return {
    items: (rows.results as IssueRow[]).map(toIssueSummary),
    total: (total.results[0] as { n: number }).n,
    page,
    pageSize: size,
  };
}

async function loadIssue(id: string, me: string | null) {
  const [issue, comments] = await env.DB.batch([
    env.DB.prepare(`SELECT i.id, i.title, i.body, i.comments_allowed, i.pinned, i.created_at, i.updated_at FROM site_issues i WHERE i.id = ? AND ${OPEN}`).bind(id),
    env.DB.prepare(
      `SELECT c.id, c.author_id, u.nickname, u.login_id, c.body, c.created_at
         FROM site_issue_comments c LEFT JOIN users u ON u.id = c.author_id
        WHERE c.issue_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at, c.id`,
    ).bind(id),
  ]);
  const row = issue.results[0] as IssueDetailRow | undefined;
  if (!row) throw issueNotFound();
  return toIssueDetail(row, comments.results as IssueCommentRow[], me);
}

export const issuesRouter = Router();

issuesRouter.get("/", async (req, res) => {
  ok(res, await listIssues(parsePage(req.query.page), ISSUE_PAGE_SIZE));
});

issuesRouter.get("/:id", async (req, res) => {
  res.set("Cache-Control", "no-store");
  ok(res, await loadIssue(parseIssueId(String(req.params.id)), optionalUser(res)));
});

issuesRouter.post("/:id/comments", idempotent, async (req, res) => {
  const me = requireUser(res);
  const issueId = parseIssueId(String(req.params.id));
  const { body } = parseInput(IssueCommentBody, req.body ?? {});
  const issue = await env.DB.prepare(`SELECT i.comments_allowed FROM site_issues i WHERE i.id = ? AND ${OPEN}`).bind(issueId).first<{ comments_allowed: number }>();
  if (!issue) throw issueNotFound();
  if (issue.comments_allowed !== 1) throw commentsClosed();
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO site_issue_comments (id, issue_id, author_id, body) VALUES (?, ?, ?, ?)").bind(id, issueId, me, body).run();
  const row = await env.DB.prepare(
    "SELECT c.id, c.author_id, u.nickname, u.login_id, c.body, c.created_at FROM site_issue_comments c LEFT JOIN users u ON u.id = c.author_id WHERE c.id = ?",
  ).bind(id).first<IssueCommentRow>();
  if (!row) throw commentNotFound();
  ok(res, toIssueComment(row, me), { status: 201 });
});

issuesRouter.delete("/:id/comments/:commentId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const issueId = parseIssueId(String(req.params.id));
  const commentId = parseIssueId(String(req.params.commentId));
  const row = await env.DB.prepare("SELECT author_id FROM site_issue_comments WHERE id = ? AND issue_id = ? AND deleted_at IS NULL")
    .bind(commentId, issueId)
    .first<{ author_id: string }>();
  if (!row) throw commentNotFound();
  if (row.author_id !== me) {
    const role = await env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(me).first<{ role: string }>();
    if (role?.role !== "admin") throw notYourComment();
  }
  await env.DB.prepare("UPDATE site_issue_comments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").bind(commentId).run();
  ok(res, { id: commentId });
});

export const adminIssuesRouter = Router();

adminIssuesRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, await listIssues(parsePage(req.query.page), ADMIN_ISSUE_PAGE_SIZE));
});

adminIssuesRouter.post("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const b = parseInput(IssueBody, req.body ?? {});
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO site_issues (id, author_id, title, body, comments_allowed, pinned) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, me, b.title, b.body, b.commentsAllowed ? 1 : 0, b.pinned ? 1 : 0)
    .run();
  ok(res, await loadIssue(id, me), { status: 201 });
});

adminIssuesRouter.patch("/:id", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const id = parseIssueId(String(req.params.id));
  const b = parseInput(IssueBody, req.body ?? {});
  const result = await env.DB.prepare(
    `UPDATE site_issues SET title = ?, body = ?, comments_allowed = ?, pinned = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND deleted_at IS NULL`,
  )
    .bind(b.title, b.body, b.commentsAllowed ? 1 : 0, b.pinned ? 1 : 0, id)
    .run();
  if (result.meta.changes === 0) throw issueNotFound();
  ok(res, await loadIssue(id, me));
});

adminIssuesRouter.delete("/:id", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  const id = parseIssueId(String(req.params.id));
  const result = await env.DB.prepare("UPDATE site_issues SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND deleted_at IS NULL").bind(id).run();
  if (result.meta.changes === 0) throw issueNotFound();
  ok(res, { id });
});
