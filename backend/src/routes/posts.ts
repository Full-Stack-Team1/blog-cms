// 글 API, mounted at /api/posts. 임시저장 = posts rows with status='DRAFT' (button_action.md 1-1·1-2·1-4, 0-2).
// Writes need Idempotency-Key; changing a draft also needs If-Match (its revision). Only the author sees a draft,
// and someone else's draft answers 404 like a missing one (0절 권한).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { Draft, DraftCount, DraftSaved } from "@api/posts";
import { requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { PostDocument, plainText } from "./post-document";
import { DRAFT_PAGE_SIZE, draftNotFound, parseDraftSort, parsePostId, toDraftPage, type DraftRow } from "./posts-schema";

export const postsRouter = Router();

/** A draft of this user that is still a draft (not published, not deleted). */
const MY_DRAFT = "id = ? AND author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL";

/** 처음 저장: makes the draft row, revision 1. */
postsRouter.post("/drafts", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { title, doc } = parseInput(PostDocument, req.body);
  const saved: DraftSaved = { id: crypto.randomUUID(), savedAt: new Date().toISOString() };
  const write = env.DB.prepare(
    `INSERT INTO posts (id, author_id, title, content, plain_text, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'DRAFT', ?, ?)`,
  ).bind(saved.id, me, title, JSON.stringify(doc), plainText(doc), saved.savedAt, saved.savedAt);
  await saveOnce(res, [write], saved, { status: 201, revision: 1 });
});

/** 자동저장·저장: overwrites the same draft when If-Match is its current revision. */
postsRouter.put("/drafts/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const revision = parseIfMatch(req.get("If-Match"));
  const { title, doc } = parseInput(PostDocument, req.body);
  const saved: DraftSaved = { id, savedAt: new Date().toISOString() };
  const write = env.DB.prepare(
    `UPDATE posts SET title = ?, content = ?, plain_text = ?, revision = revision + 1, updated_at = ?
      WHERE ${MY_DRAFT} AND revision = ?`,
  ).bind(title, JSON.stringify(doc), plainText(doc), saved.savedAt, id, me, revision);
  if (await saveOnce(res, [write], saved, { revision: revision + 1 })) return;
  // Nothing changed: not my draft (404) or someone saved first (409 with the revision to reload).
  const row = await env.DB.prepare(`SELECT revision FROM posts WHERE ${MY_DRAFT}`).bind(id, me).first<{ revision: number }>();
  if (!row) throw draftNotFound();
  throw revisionConflict(row.revision);
});

/** 저장 개수 (1-2). */
postsRouter.get("/drafts/count", async (_req, res) => {
  const me = requireUser(res);
  const row = await env.DB.prepare("SELECT count(*) AS n FROM posts WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL")
    .bind(me)
    .first<{ n: number }>();
  const data: DraftCount = { count: row?.n ?? 0 };
  ok(res, data);
});

/** 임시저장 글 목록 (1-4): newest (latest) or oldest save first, DRAFT_PAGE_SIZE per page. */
postsRouter.get("/drafts", async (req, res) => {
  const me = requireUser(res);
  const sort = parseDraftSort(req.query.sort);
  const cursor = cursorParam(req.query.cursor);
  const [cmp, dir] = sort === "latest" ? ["<", "DESC"] : [">", "ASC"];
  const after = cursor ? `AND (updated_at, id) ${cmp} (?, ?)` : "";
  const { results } = await env.DB.prepare(
    `SELECT id, title, updated_at FROM posts
      WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL ${after}
      ORDER BY updated_at ${dir}, id ${dir} LIMIT ?`,
  )
    .bind(...(cursor ? [me, cursor.at, cursor.id] : [me]), DRAFT_PAGE_SIZE + 1)
    .all<DraftRow>();
  const { items, nextCursor } = toDraftPage(results);
  ok(res, items, { nextCursor });
});

/** 불러오기: the whole draft and its revision (the next save sends it as If-Match). */
postsRouter.get("/drafts/:id", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const row = await env.DB.prepare(`SELECT title, content, updated_at, revision FROM posts WHERE ${MY_DRAFT}`)
    .bind(id, me)
    .first<{ title: string; content: string; updated_at: string; revision: number }>();
  if (!row) throw draftNotFound();
  const data: Draft = { id, title: row.title, doc: JSON.parse(row.content) as Draft["doc"], savedAt: row.updated_at };
  ok(res, data, { revision: row.revision });
});

/** 임시저장 글 삭제 (영구). Cleaning up its photos waits for the media table (feat/backend-media-cleanup). */
postsRouter.delete("/drafts/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const write = env.DB.prepare(`DELETE FROM posts WHERE ${MY_DRAFT}`).bind(id, me);
  if (!(await saveOnce(res, [write], null))) throw draftNotFound();
});
