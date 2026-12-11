// 스팸 필터·차단된 댓글 API (#329 ②, button_action.md 8-13, 8-15), mounted at /api/blog.
// GET/PUT /api/blog/spam-filters: my four lists, one row in comment_spam_filters (0016). PUT replaces them whole and the last
// save stays (Idempotency-Key, no If-Match: blog_settings' revision is another area's and is not mixed in).
// GET /api/blog/blocked?page=: comments on my live posts that the filters sent to my trash (comments.spam) and are still there.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { BlockedCommentPage, SpamFilters } from "@api/comments";
import { requireUser } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { BLOCKED_PAGE_SIZE, SpamFiltersBody, parseBlockedPage, parseSavedFilters, toBlockedComment, type BlockedCommentRow } from "./spam-filters-schema";

export const spamFiltersRouter = Router();

spamFiltersRouter.get("/spam-filters", async (_req, res) => {
  const me = requireUser(res);
  const row = await env.DB.prepare("SELECT filters FROM comment_spam_filters WHERE user_id = ?").bind(me).first<{ filters: string }>();
  ok(res, parseSavedFilters(row?.filters));
});

spamFiltersRouter.put("/spam-filters", idempotent, async (req, res) => {
  const me = requireUser(res);
  const filters: SpamFilters = parseInput(SpamFiltersBody, req.body);
  const write = env.DB.prepare(
    `INSERT INTO comment_spam_filters (user_id, filters, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
     ON CONFLICT (user_id) DO UPDATE SET filters = excluded.filters, updated_at = excluded.updated_at`,
  ).bind(me, JSON.stringify(filters));
  await saveOnce(res, [write], filters);
});

/** Binds: me (posts), me (trash). The same rows as the 댓글 휴지통 (#266) with spam set. */
const BLOCKED = `p.author_id = ? AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
  AND c.spam IS NOT NULL AND c.deleted_at IS NOT NULL AND c.deleted_by = ?`;
const FROM = "FROM comments c JOIN posts p ON p.id = c.post_id";

spamFiltersRouter.get("/blocked", async (req, res) => {
  const me = requireUser(res);
  const page = parseBlockedPage(req.query as Record<string, unknown>);
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n ${FROM} WHERE ${BLOCKED}`).bind(me, me),
    env.DB.prepare(
      `SELECT c.id, c.post_id, p.title AS post_title, c.parent_id, c.user_id, u.nickname, c.text, c.created_at, c.deleted_at,
              c.spam, 0 AS reply_count
         ${FROM} LEFT JOIN users u ON u.id = c.user_id
        WHERE ${BLOCKED}
        ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
    ).bind(me, me, BLOCKED_PAGE_SIZE, (page - 1) * BLOCKED_PAGE_SIZE),
  ]);
  const data: BlockedCommentPage = {
    items: ((rows?.results ?? []) as BlockedCommentRow[]).map(toBlockedComment),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page,
    pageSize: BLOCKED_PAGE_SIZE,
  };
  ok(res, data);
});
