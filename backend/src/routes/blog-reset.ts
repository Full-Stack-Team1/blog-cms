// 블로그 초기화 (button_action.md 8-15, 공동작업규칙 4절 최성원). Types in /api/blog-reset.ts. Mounted at /api/blog.
// Removes what I made in this blog across several areas' tables (posts, media, comments, categories, settings), so the
// D1 part runs as one batch: it all goes or nothing does. The R2 files go after the rows; a file R2 fails to delete is
// only logged (its row is already gone, so nothing points at it).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { BlogResetResult } from "@api/blog-reset";
import { requireUser } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { BlogResetBody, chunks, OPTIONAL_TABLES, resetStatements } from "./blog-reset-schema";
import { withSmallKeys } from "./media-small";

export const blogResetRouter = Router();

blogResetRouter.post("/reset", idempotent, async (req, res) => {
  const me = requireUser(res);
  parseInput(BlogResetBody, req.body);
  const [tables, keys, counts] = await env.DB.batch([
    env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${OPTIONAL_TABLES.map(() => "?").join(", ")})`).bind(...OPTIONAL_TABLES),
    env.DB.prepare("SELECT storage_key FROM media WHERE owner_id = ?").bind(me),
    env.DB.prepare(
      `SELECT (SELECT count(*) FROM posts WHERE author_id = ?1) AS posts, (SELECT count(*) FROM media WHERE owner_id = ?1) AS media,
              (SELECT count(*) FROM comments WHERE post_id IN (SELECT id FROM posts WHERE author_id = ?1)) AS comments,
              (SELECT count(*) FROM categories WHERE user_id = ?1) AS categories`,
    ).bind(me),
  ]);
  const present = new Set((tables.results as { name: string }[]).map((t) => t.name));
  await env.DB.batch(resetStatements(present).map((sql) => env.DB.prepare(sql).bind(me)));
  for (const part of chunks(withSmallKeys((keys.results as { storage_key: string }[]).map((k) => k.storage_key)))) {
    try {
      await env.MEDIA.delete(part);
    } catch (error) {
      console.error("blog reset: R2 delete failed", { user: me, files: part.length, error: String(error) });
    }
  }
  const data = counts.results[0] as BlogResetResult;
  ok(res, data);
});
