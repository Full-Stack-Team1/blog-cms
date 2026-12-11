// 운영자 쪽지 (api/admin-notes.ts). Mounted at /api/admin/notes. Admins only (requireAdmin: 401 signed out, 403 not an admin).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { NOTES_LIMIT, SendNoteBody, noRecipients, parseNotesQuery, toOperatorNote, type OperatorNoteRow } from "./admin-notes-schema";

export const adminNotesRouter = Router();

const COLUMNS = `n.id, n.title, n.body, coalesce(s.nickname, s.login_id) AS sender_name, n.created_at,
  (SELECT count(*) FROM operator_note_recipients c WHERE c.note_id = n.id) AS recipient_count`;
const FROM = "FROM operator_notes n LEFT JOIN users s ON s.id = n.sender_id";

/** 쪽지 보내기: 고른 회원 중 있는 회원에게만. 한 명도 없으면 400(아무것도 저장하지 않는다). */
adminNotesRouter.post("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { title, body, userIds } = parseInput(SendNoteBody, req.body ?? {});
  const ids = JSON.stringify(userIds);
  const found = await env.DB.prepare("SELECT count(*) AS n FROM users WHERE id IN (SELECT value FROM json_each(?))").bind(ids).first<{ n: number }>();
  const count = found?.n ?? 0;
  if (count === 0) throw noRecipients();

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const writes = [
    env.DB.prepare("INSERT INTO operator_notes (id, sender_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, me, title, body, createdAt),
    // Last: no row added (every recipient went away meanwhile) undoes the batch.
    env.DB.prepare("INSERT INTO operator_note_recipients (note_id, user_id) SELECT ?, id FROM users WHERE id IN (SELECT value FROM json_each(?))").bind(id, ids),
  ];
  const sender = await env.DB.prepare("SELECT coalesce(nickname, login_id) AS name FROM users WHERE id = ?").bind(me).first<{ name: string | null }>();
  const note = toOperatorNote({ id, title, body, sender_name: sender?.name ?? null, recipient_count: count, created_at: createdAt });
  if (await saveOnce(res, writes, note, { status: 201 })) return;
  throw noRecipients();
});

/** 쪽지 이력: ?userId=면 그 회원이 받은 쪽지(읽은 시각 포함), 없으면 최근 보낸 쪽지. 새 것부터 50개. */
adminNotesRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  const userId = parseNotesQuery(req.query);
  const rows =
    userId === undefined
      ? await env.DB.prepare(`SELECT ${COLUMNS} ${FROM} ORDER BY n.created_at DESC, n.id DESC LIMIT ?`).bind(NOTES_LIMIT).all<OperatorNoteRow>()
      : await env.DB.prepare(
          `SELECT ${COLUMNS}, r.read_at ${FROM} JOIN operator_note_recipients r ON r.note_id = n.id AND r.user_id = ?
            ORDER BY n.created_at DESC, n.id DESC LIMIT ?`,
        )
          .bind(userId, NOTES_LIMIT)
          .all<OperatorNoteRow>();
  ok(res, (rows.results ?? []).map(toOperatorNote));
});
