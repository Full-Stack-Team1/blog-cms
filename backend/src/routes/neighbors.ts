// 이웃 API, mounted at /api/neighbors (button_action.md 8-7, 8-2·8-5 [이웃추가], 8-15 서로이웃 신청).
// One row in neighbors = "user_id added target_id". 서로이웃 = both rows exist; worked out with EXISTS, not stored (8-7).
// Writes need Idempotency-Key; a link has no revision, so no If-Match.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { NeighborAdded, NeighborGroupMove, NeighborPage, NeighborRequest } from "@api/neighbors";
import { requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { GroupMoveBody, PAGE_SIZE, REQUESTS_MAX, parseDirection, parseUserId, refuseUntilUsers, toPage, type NeighborRow } from "./neighbors-schema";

export const neighborsRouter = Router();

/** 1 when `other` also added `me`. */
const MUTUAL = "EXISTS (SELECT 1 FROM neighbors r WHERE r.user_id = n.target_id AND r.target_id = n.user_id)";

/** 내가 추가한(out) / 나를 추가한(in) 이웃, newest first. */
neighborsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  refuseUntilUsers(req.query);
  const direction = parseDirection(req.query.direction);
  const cursor = cursorParam(req.query.cursor);
  const [mine, other, group] = direction === "out" ? ["n.user_id", "n.target_id", "n.group_id"] : ["n.target_id", "n.user_id", "NULL"];
  const after = cursor ? `AND (n.created_at, ${other}) < (?, ?)` : "";
  const list = env.DB.prepare(
    `SELECT ${other} AS other_id, n.created_at, ${group} AS group_id, ${MUTUAL} AS mutual
       FROM neighbors n WHERE ${mine} = ? ${after}
      ORDER BY n.created_at DESC, ${other} DESC LIMIT ?`,
  ).bind(...(cursor ? [me, cursor.at, cursor.id] : [me]), PAGE_SIZE + 1);
  const total = env.DB.prepare(`SELECT count(*) AS n FROM neighbors n WHERE ${mine} = ?`).bind(me);
  const [rows, count] = await env.DB.batch([list, total]);
  const { items, nextCursor } = toPage(rows.results as unknown as NeighborRow[]);
  const data: NeighborPage = { items, total: (count.results[0] as { n: number }).n };
  ok(res, data, { nextCursor });
});

/** 서로이웃 신청: people who added me that I have not added back. */
neighborsRouter.get("/requests", async (_req, res) => {
  const me = requireUser(res);
  const { results } = await env.DB.prepare(
    `SELECT n.user_id, n.created_at FROM neighbors n
      WHERE n.target_id = ? AND NOT EXISTS (SELECT 1 FROM neighbors r WHERE r.user_id = ? AND r.target_id = n.user_id)
      ORDER BY n.created_at DESC, n.user_id DESC LIMIT ?`,
  )
    .bind(me, me, REQUESTS_MAX)
    .all<{ user_id: string; created_at: string }>();
  ok(res, results.map((r): NeighborRequest => ({ userId: r.user_id, requestedAt: r.created_at })));
});

/** [이웃추가]. Adding someone who already added me makes us 서로이웃. */
neighborsRouter.post("/:userId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const target = parseUserId(String(req.params.userId));
  if (target === me) throw new ApiError(400, "VALIDATION_FAILED", "자기 자신은 이웃으로 추가할 수 없습니다.");
  const reverse = await env.DB.prepare("SELECT 1 AS x FROM neighbors WHERE user_id = ? AND target_id = ?").bind(target, me).first();
  // 알림 (8-9 "님이 나를 이웃으로 추가했어요"): only when the link is new, so it runs before the INSERT that makes it.
  const notify = env.DB.prepare(
    `INSERT INTO notifications (id, user_id, kind, actor_id) SELECT ?, ?, 'neighbor', ?
      WHERE NOT EXISTS (SELECT 1 FROM neighbors WHERE user_id = ? AND target_id = ?)`,
  ).bind(crypto.randomUUID(), target, me, me, target);
  const write = env.DB.prepare("INSERT INTO neighbors (user_id, target_id) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(me, target);
  const data: NeighborAdded = { userId: target, mutual: reverse !== null };
  if (!(await saveOnce(res, [notify, write], data, { status: 201 }))) throw new ApiError(409, "CONFLICT", "이미 이웃입니다.");
});

/** ⋮ 그룹 이동: put a neighbor I added into one of my groups, or out of any group (groupId null). */
neighborsRouter.patch("/:userId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const target = parseUserId(String(req.params.userId));
  const { groupId } = parseInput(GroupMoveBody, req.body);
  const write = env.DB.prepare(
    `UPDATE neighbors SET group_id = ? WHERE user_id = ? AND target_id = ?
        AND (? IS NULL OR EXISTS (SELECT 1 FROM neighbor_groups g WHERE g.id = ? AND g.user_id = ?))`,
  ).bind(groupId, me, target, groupId, groupId, me);
  const data: NeighborGroupMove = { groupId };
  if (await saveOnce(res, [write], data)) return;
  const linked = await env.DB.prepare("SELECT 1 AS x FROM neighbors WHERE user_id = ? AND target_id = ?").bind(me, target).first();
  if (!linked) throw new ApiError(404, "NOT_FOUND", "이웃이 아닙니다.");
  throw new ApiError(404, "NOT_FOUND", "그룹을 찾을 수 없습니다.");
});

/** 이웃 끊기. */
neighborsRouter.delete("/:userId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const target = parseUserId(String(req.params.userId));
  const write = env.DB.prepare("DELETE FROM neighbors WHERE user_id = ? AND target_id = ?").bind(me, target);
  if (!(await saveOnce(res, [write], null))) throw new ApiError(404, "NOT_FOUND", "이웃이 아닙니다.");
});
