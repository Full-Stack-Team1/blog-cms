// 이달의 블로그 운영자 선정 (api/admin-monthly.ts, #430). Mounted at /api/admin/monthly-blogs. Admins only
// (requireAdmin: 401 signed out, 403 not an admin). 저장은 그 달 선정을 통째로 바꾸고(monthly_blog_picks 0039),
// 블로그 첫 화면 목록 캐시(home.ts memo)를 이 인스턴스에서 지운다. 다른 인스턴스는 1분 안에 바뀐다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { forgetMemo } from "../http/memo";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { parseMonth } from "./home-schema";
import { PICK_COLUMNS, PICK_FROM, PutMonthlyPicksBody, toMonthlyPicks, unknownPickedUser, type PickRow } from "./admin-monthly-schema";

export const adminMonthlyRouter = Router();

const loadPicks = async (month: string) => {
  const { results } = await env.DB.prepare(`SELECT ${PICK_COLUMNS} ${PICK_FROM} WHERE k.month = ? ORDER BY k.position`).bind(month).all<PickRow>();
  return toMonthlyPicks(month, results);
};

adminMonthlyRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, await loadPicks(parseMonth(req.query.month)));
});

adminMonthlyRouter.put("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { month, userIds } = parseInput(PutMonthlyPicksBody, req.body ?? {});
  if (userIds.length > 0) {
    const found = await env.DB.prepare("SELECT count(*) AS n FROM users WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(userIds))
      .first<{ n: number }>();
    if ((found?.n ?? 0) !== userIds.length) throw unknownPickedUser();
  }
  const now = new Date().toISOString();
  const writes = [
    env.DB.prepare("DELETE FROM monthly_blog_picks WHERE month = ?").bind(month),
    ...userIds.map((id, i) =>
      env.DB.prepare("INSERT INTO monthly_blog_picks (month, user_id, position, picked_by, picked_at) VALUES (?, ?, ?, ?, ?)").bind(month, id, i + 1, me, now),
    ),
    // Last, and always one row: who changed this month and when (an empty list, back to automatic, is a change too).
    env.DB.prepare(
      `INSERT INTO monthly_blog_pick_months (month, updated_by, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (month) DO UPDATE SET updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    ).bind(month, me, now),
  ];
  // The reply is read before the writes so saveOnce can store it; it is what the picks will be.
  const rows = userIds.length === 0 ? [] : (
    await env.DB.prepare(
      `SELECT u.id AS user_id, u.nickname, u.login_id, b.title,
              (SELECT count(*) FROM posts p WHERE p.author_id = u.id AND p.status = 'PUBLISHED' AND +p.visibility = 'public'
                 AND p.deleted_at IS NULL AND p.kind = 'post') AS post_count
         FROM users u LEFT JOIN blog_profiles b ON b.user_id = u.id WHERE u.id IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(userIds)).all<PickRow>()
  ).results.sort((a, b) => userIds.indexOf(a.user_id) - userIds.indexOf(b.user_id));
  if (!(await saveOnce(res, writes, toMonthlyPicks(month, rows)))) throw new Error("monthly picks were not saved");
  forgetMemo(`home:monthly-blogs:${month}`);
});
