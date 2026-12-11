// 문의하기·고객센터 (api/support.ts, #435, button_action.md 8-19·10-9). 회원은 자기 문의만 보고 답장하고(supportRouter, /api/support),
// 운영자는 모든 문의를 상태별로 보고 답하고 닫는다(adminSupportRouter, /api/admin/support). 가져온 고객센터·문의 채팅 화면을 이 하나로 묶었다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin, requireUser } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { parsePage } from "./issues-schema";
import { refuseBanned } from "./moderation";
import {
  ADMIN_SUPPORT_PAGE_SIZE, MY_SUPPORT_MAX, MessageBody, NewThreadBody, StatusBody, parseStatusFilter, parseThreadId, threadClosed, threadNotFound,
  toMessage, toThread, unreadSql, type MessageRow, type ThreadRow,
} from "./support-schema";

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const columns = (side: "user" | "staff") =>
  `t.id, t.user_id, u.nickname, u.login_id, t.subject, t.status, t.created_at, t.last_message_at, ${unreadSql(side)} AS unread`;

/** One thread with its messages; marks it read for that side first. owner: the member it must belong to (null for staff). */
async function readThread(id: string, side: "user" | "staff", owner: string | null) {
  const mark = env.DB.prepare(`UPDATE support_threads SET ${side}_read_at = ${NOW} WHERE id = ?${owner ? " AND user_id = ?" : ""}`)
    .bind(...(owner ? [id, owner] : [id]));
  const [, thread, messages] = await env.DB.batch([
    mark,
    env.DB.prepare(`SELECT ${columns(side)} FROM support_threads t LEFT JOIN users u ON u.id = t.user_id WHERE t.id = ?${owner ? " AND t.user_id = ?" : ""}`)
      .bind(...(owner ? [id, owner] : [id])),
    env.DB.prepare("SELECT id, from_staff, body, created_at FROM support_messages WHERE thread_id = ? ORDER BY created_at, id").bind(id),
  ]);
  const row = thread.results[0] as ThreadRow | undefined;
  if (!row) throw threadNotFound();
  return { ...toThread(row), messages: (messages.results as MessageRow[]).map(toMessage) };
}

/** Adds a message and moves the thread's status (member → open, staff → answered). */
async function addMessage(threadId: string, author: string, fromStaff: boolean, body: string) {
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO support_messages (id, thread_id, author_id, from_staff, body) VALUES (?, ?, ?, ?, ?)").bind(id, threadId, author, fromStaff ? 1 : 0, body),
    env.DB.prepare(`UPDATE support_threads SET status = ?, last_message_at = ${NOW}, ${fromStaff ? "staff" : "user"}_read_at = ${NOW} WHERE id = ?`)
      .bind(fromStaff ? "answered" : "open", threadId),
  ]);
  const row = await env.DB.prepare("SELECT id, from_staff, body, created_at FROM support_messages WHERE id = ?").bind(id).first<MessageRow>();
  if (!row) throw threadNotFound();
  return toMessage(row);
}

export const supportRouter = Router();

supportRouter.get("/threads", async (_req, res) => {
  const me = requireUser(res);
  res.set("Cache-Control", "no-store");
  const { results } = await env.DB.prepare(
    `SELECT ${columns("user")} FROM support_threads t LEFT JOIN users u ON u.id = t.user_id WHERE t.user_id = ? ORDER BY t.last_message_at DESC, t.id DESC LIMIT ?`,
  ).bind(me, MY_SUPPORT_MAX).all<ThreadRow>();
  ok(res, results.map(toThread));
});

supportRouter.post("/threads", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { subject, body } = parseInput(NewThreadBody, req.body ?? {});
  await refuseBanned(subject, body); // 금칙어(#436)
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO support_threads (id, user_id, subject) VALUES (?, ?, ?)").bind(id, me, subject).run();
  await addMessage(id, me, false, body);
  ok(res, await readThread(id, "user", me), { status: 201 });
});

supportRouter.get("/threads/:id", async (req, res) => {
  const me = requireUser(res);
  res.set("Cache-Control", "no-store");
  ok(res, await readThread(parseThreadId(String(req.params.id)), "user", me));
});

supportRouter.post("/threads/:id/messages", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parseThreadId(String(req.params.id));
  const { body } = parseInput(MessageBody, req.body ?? {});
  await refuseBanned(body); // 금칙어(#436)
  const t = await env.DB.prepare("SELECT status FROM support_threads WHERE id = ? AND user_id = ?").bind(id, me).first<{ status: string }>();
  if (!t) throw threadNotFound();
  if (t.status === "closed") throw threadClosed();
  ok(res, await addMessage(id, me, false, body), { status: 201 });
});

export const adminSupportRouter = Router();

adminSupportRouter.get("/threads", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const status = parseStatusFilter(req.query.status);
  const page = parsePage(req.query.page);
  const where = status === "all" ? "" : "WHERE t.status = ?";
  const [rows, total, counts] = await env.DB.batch([
    env.DB.prepare(`SELECT ${columns("staff")} FROM support_threads t LEFT JOIN users u ON u.id = t.user_id ${where} ORDER BY t.last_message_at DESC, t.id DESC LIMIT ? OFFSET ?`)
      .bind(...(status === "all" ? [] : [status]), ADMIN_SUPPORT_PAGE_SIZE, (page - 1) * ADMIN_SUPPORT_PAGE_SIZE),
    env.DB.prepare(`SELECT count(*) AS n FROM support_threads t ${where}`).bind(...(status === "all" ? [] : [status])),
    env.DB.prepare("SELECT status, count(*) AS n FROM support_threads GROUP BY status"),
  ]);
  const byStatus = { open: 0, answered: 0, closed: 0 };
  for (const c of counts.results as { status: keyof typeof byStatus; n: number }[]) byStatus[c.status] = c.n;
  ok(res, {
    items: (rows.results as ThreadRow[]).map(toThread),
    total: (total.results[0] as { n: number }).n,
    page,
    pageSize: ADMIN_SUPPORT_PAGE_SIZE,
    counts: byStatus,
  });
});

adminSupportRouter.get("/threads/:id", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, await readThread(parseThreadId(String(req.params.id)), "staff", null));
});

adminSupportRouter.post("/threads/:id/messages", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const id = parseThreadId(String(req.params.id));
  const { body } = parseInput(MessageBody, req.body ?? {});
  const t = await env.DB.prepare("SELECT status FROM support_threads WHERE id = ?").bind(id).first<{ status: string }>();
  if (!t) throw threadNotFound();
  if (t.status === "closed") throw threadClosed();
  ok(res, await addMessage(id, me, true, body), { status: 201 });
});

adminSupportRouter.patch("/threads/:id", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  const id = parseThreadId(String(req.params.id));
  const { status } = parseInput(StatusBody, req.body ?? {});
  // 다시 열면 마지막 말이 운영자 것이면 답변함, 아니면 답변 대기.
  const next = status === "closed" ? "'closed'"
    : "CASE WHEN (SELECT from_staff FROM support_messages WHERE thread_id = support_threads.id ORDER BY created_at DESC, id DESC LIMIT 1) = 1 THEN 'answered' ELSE 'open' END";
  const r = await env.DB.prepare(`UPDATE support_threads SET status = ${next} WHERE id = ?`).bind(id).run();
  if (r.meta.changes === 0) throw threadNotFound();
  ok(res, await readThread(id, "staff", null));
});
