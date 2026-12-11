// 이웃 그룹 API, mounted at /api/neighbor-groups (button_action.md 8-7 [새그룹], 그룹 목록). My groups only.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { NeighborGroup, NeighborGroupItem } from "@api/neighbors";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { GROUPS_MAX, GroupBody, parseGroupId } from "./neighbors-schema";

export const neighborGroupsRouter = Router();

/** 그룹 목록, oldest first, with the number of my neighbors in each. At most GROUPS_MAX, so no paging. */
neighborGroupsRouter.get("/", async (_req, res) => {
  const me = requireUser(res);
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.name, (SELECT count(*) FROM neighbors n WHERE n.user_id = g.user_id AND n.group_id = g.id) AS count
       FROM neighbor_groups g WHERE g.user_id = ? ORDER BY g.created_at, g.id`,
  )
    .bind(me)
    .all<NeighborGroupItem>();
  ok(res, results);
});

/**
 * 새그룹. Names are unique per user; the limit keeps the group list on one screen.
 * The limit is checked inside the INSERT itself, so two requests at the same moment cannot pass it together.
 */
neighborGroupsRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { name } = parseInput(GroupBody, req.body);
  const group: NeighborGroup = { id: crypto.randomUUID(), name };
  const write = env.DB.prepare(
    `INSERT INTO neighbor_groups (id, user_id, name)
       SELECT ?, ?, ? WHERE (SELECT count(*) FROM neighbor_groups WHERE user_id = ?) < ?
     ON CONFLICT (user_id, name) DO NOTHING`,
  ).bind(group.id, me, name, me, GROUPS_MAX);
  if (await saveOnce(res, [write], group, { status: 201 })) return;
  // Nothing was inserted: either the name is taken or the limit is reached.
  const taken = await env.DB.prepare("SELECT 1 AS x FROM neighbor_groups WHERE user_id = ? AND name = ?").bind(me, name).first();
  if (taken) throw new ApiError(409, "CONFLICT", "같은 이름의 그룹이 있습니다.");
  throw new ApiError(400, "VALIDATION_FAILED", `그룹은 ${GROUPS_MAX}개까지 만들 수 있습니다.`);
});

/** 그룹 이름 바꾸기. */
neighborGroupsRouter.patch("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parseGroupId(String(req.params.id));
  const { name } = parseInput(GroupBody, req.body);
  const write = env.DB.prepare(
    `UPDATE neighbor_groups SET name = ? WHERE id = ? AND user_id = ?
        AND NOT EXISTS (SELECT 1 FROM neighbor_groups o WHERE o.user_id = ? AND o.name = ? AND o.id <> ?)`,
  ).bind(name, id, me, me, name, id);
  const group: NeighborGroup = { id, name };
  if (await saveOnce(res, [write], group)) return;
  const mine = await env.DB.prepare("SELECT 1 AS x FROM neighbor_groups WHERE id = ? AND user_id = ?").bind(id, me).first();
  if (!mine) throw new ApiError(404, "NOT_FOUND", "그룹을 찾을 수 없습니다.");
  throw new ApiError(409, "CONFLICT", "같은 이름의 그룹이 있습니다.");
});

/** 그룹 지우기. Its neighbors stay neighbors and become 그룹 없음. */
neighborGroupsRouter.delete("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parseGroupId(String(req.params.id));
  const release = env.DB.prepare("UPDATE neighbors SET group_id = NULL WHERE user_id = ? AND group_id = ?").bind(me, id);
  const write = env.DB.prepare("DELETE FROM neighbor_groups WHERE id = ? AND user_id = ?").bind(id, me);
  if (!(await saveOnce(res, [release, write], null))) throw new ApiError(404, "NOT_FOUND", "그룹을 찾을 수 없습니다.");
});
