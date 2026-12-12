// 블로그 홈 새 글 (button_action.md 8-2) and a member's name by id, for screens that get only ids (이웃·알림).
// Read only. 새 글 is open to everyone, signed in or not (the blog home shows it signed out, #416); a member's name needs sign-in.
// Types in /api/feed.ts.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { FeedItem, FeedPage, PublicUser } from "@api/feed";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";

/** How many posts the home shows at once. */
const FEED_MAX = 30;
const EXCERPT = 150;
const ID = /^[0-9a-f-]{36}$/;

type FeedRow = { id: string; slug: string | null; author_id: string; nickname: string | null; login_id: string | null; title: string; excerpt: string; cover: string | null; published_at: string };

export const feedRouter = Router();

/** The newest public, published, not deleted posts of every blog. No sign-in: only what any public post page shows anyway. */
feedRouter.get("/", async (_req, res) => {
  const rows = await env.DB.prepare(
    `SELECT p.id, p.slug, p.author_id, u.nickname, u.login_id, p.title, substr(p.plain_text, 1, ${EXCERPT}) AS excerpt,
            p.cover_photo_id AS cover, p.published_at
       FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post'
      ORDER BY p.published_at DESC, p.id DESC LIMIT ?`,
  ).bind(FEED_MAX).all<FeedRow>();
  const items: FeedItem[] = rows.results.map((r) => ({
    id: r.id,
    author: { id: r.author_id, nickname: r.nickname, loginId: r.login_id },
    title: r.title,
    excerpt: r.excerpt,
    coverUrl: r.cover ? `/api/media/${r.cover}` : null,
    publishedAt: r.published_at,
    slug: r.slug,
  }));
  const data: FeedPage = { items };
  ok(res, data);
});

export const usersRouter = Router();

/** A member's name (이웃·알림 give only ids). */
usersRouter.get("/:id", async (req, res) => {
  requireUser(res);
  const id = String(req.params.id);
  if (!ID.test(id)) throw new ApiError(404, "NOT_FOUND", "회원을 찾을 수 없어요.");
  const row = await env.DB.prepare("SELECT id, nickname, login_id FROM users WHERE id = ?").bind(id).first<{ id: string; nickname: string | null; login_id: string | null }>();
  if (!row) throw new ApiError(404, "NOT_FOUND", "회원을 찾을 수 없어요.");
  const data: PublicUser = { id: row.id, nickname: row.nickname, loginId: row.login_id };
  ok(res, data);
});
