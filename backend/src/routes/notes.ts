// 받은 운영자 쪽지 (api/admin-notes.ts MyNotes). Mounted at /api/notes. 블로그 메시지 목록 맨 위 "운영자" 대화가 쓴다(읽기만,
// 답장 없음). 로그인한 사람만(requireUser: 401).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { MyNote, MyNotes } from "@api/admin-notes";
import { requireUser } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";

export const notesRouter = Router();

/** Shown in the room: the newest 100, oldest first (a chat reads top to bottom). */
const LIMIT = 100;

notesRouter.get("/", async (_req, res) => {
  const userId = requireUser(res);
  res.set("Cache-Control", "no-store");
  const [rows, unread] = await env.DB.batch([
    env.DB.prepare(
      `SELECT * FROM (SELECT n.id, n.title, n.body, n.created_at, r.read_at FROM operator_note_recipients r
         JOIN operator_notes n ON n.id = r.note_id WHERE r.user_id = ? ORDER BY n.created_at DESC, n.id DESC LIMIT ?)
       ORDER BY created_at, id`,
    ).bind(userId, LIMIT),
    env.DB.prepare("SELECT count(*) AS n FROM operator_note_recipients WHERE user_id = ? AND read_at IS NULL").bind(userId),
  ]);
  const items: MyNote[] = ((rows?.results ?? []) as { id: string; title: string; body: string; created_at: string; read_at: string | null }[]).map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    createdAt: r.created_at,
    readAt: r.read_at,
  }));
  const data: MyNotes = { items, unread: (unread?.results as { n: number }[] | undefined)?.[0]?.n ?? 0 };
  ok(res, data);
});

/** 운영자 대화를 열면 안 읽은 쪽지를 모두 읽음으로. 이미 다 읽었으면 바뀌는 것 없이 200. */
notesRouter.post("/read", idempotent, async (_req, res) => {
  const write = env.DB.prepare(
    "UPDATE operator_note_recipients SET read_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND read_at IS NULL",
  ).bind(requireUser(res));
  if (!(await saveOnce(res, [write], null))) ok(res, null);
});
