// 이웃 그룹 API, mounted at /api/neighbor-groups (button_action.md 8-7 [새그룹]). My groups only.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { NeighborGroup } from "@api/neighbors";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseInput } from "../http/validate";
import { GROUPS_MAX, GroupBody } from "./neighbors-schema";

export const neighborGroupsRouter = Router();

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
