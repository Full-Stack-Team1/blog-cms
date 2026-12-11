// 블로그 홈에 운영자가 고른 글 (api/home-picks.ts, #434, button_action.md 8-10·10-8). GET /api/home/picks는 home.ts(누구나),
// adminHomePicksRouter → /api/admin/home-picks(관리자만). 저장하면 이 인스턴스의 home:picks 캐시를 지운다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { forgetMemo } from "../http/memo";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { EXCERPT } from "./home-schema";
import { PutHomePicksBody, notOpenPost, pickedPostIds, toAdminHomePicks, type PickRow } from "./home-picks-schema";

const OPEN = "p.status = 'PUBLISHED' AND +p.visibility = 'public' AND p.deleted_at IS NULL AND p.kind = 'post'";

/** Every pick with its post (gone posts too), featured first then collections, each in order. */
export async function loadPickRows(): Promise<PickRow[]> {
  const { results } = await env.DB.prepare(
    `WITH picks AS (
       SELECT 'featured' AS slot, NULL AS kind, NULL AS title, NULL AS lead, 0 AS cpos, f.position AS ppos, f.post_id FROM home_featured f
       UNION ALL
       SELECT c.id, c.kind, c.title, c.lead, c.position, cp.position, cp.post_id
         FROM home_collections c JOIN home_collection_posts cp ON cp.collection_id = c.id
     )
     SELECT k.slot, k.kind, k.title, k.lead, k.post_id AS id, p.title AS post_title, substr(p.plain_text, 1, ${EXCERPT}) AS excerpt,
            p.cover_photo_id AS cover, p.author_id, u.nickname, u.login_id, p.published_at,
            CASE WHEN p.id IS NOT NULL AND ${OPEN} THEN 1 ELSE 0 END AS open
       FROM picks k LEFT JOIN posts p ON p.id = k.post_id LEFT JOIN users u ON u.id = p.author_id
      ORDER BY k.slot <> 'featured', k.kind, k.cpos, k.ppos`,
  ).all<PickRow>();
  return results;
}

export const adminHomePicksRouter = Router();

adminHomePicksRouter.get("/", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, toAdminHomePicks(await loadPickRows()));
});

adminHomePicksRouter.put("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const body = parseInput(PutHomePicksBody, req.body ?? {});
  const ids = pickedPostIds(body);
  if (ids.length > 0) {
    const { results } = await env.DB.prepare(`SELECT p.id FROM posts p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${OPEN}`)
      .bind(JSON.stringify(ids))
      .all<{ id: string }>();
    if (results.length !== ids.length) throw notOpenPost();
  }
  const collections = body.collections.map((c) => ({ ...c, id: crypto.randomUUID() }));
  await env.DB.batch([
    env.DB.prepare("DELETE FROM home_featured"),
    ...body.featured.map((id, i) => env.DB.prepare("INSERT INTO home_featured (post_id, position, picked_by) VALUES (?, ?, ?)").bind(id, i + 1, me)),
    env.DB.prepare("DELETE FROM home_collection_posts"),
    env.DB.prepare("DELETE FROM home_collections"),
    ...collections.map((c, i) =>
      env.DB.prepare("INSERT INTO home_collections (id, kind, title, lead, position, created_by) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(c.id, c.kind, c.title, c.kind === "focus" ? c.lead : "", i + 1, me),
    ),
    ...collections.flatMap((c) =>
      c.postIds.map((id, i) => env.DB.prepare("INSERT INTO home_collection_posts (collection_id, post_id, position) VALUES (?, ?, ?)").bind(c.id, id, i + 1)),
    ),
  ]);
  forgetMemo("home:picks");
  ok(res, toAdminHomePicks(await loadPickRows()));
});
