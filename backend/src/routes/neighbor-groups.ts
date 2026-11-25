// 이웃 그룹 API, mounted at /api/neighbor-groups (button_action.md 8-7 [새그룹]). My groups only.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { NeighborGroup } from "@api/neighbors";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseInput } from "../http/validate";
import { GROUPS_MAX, GroupBody } from "./neighbors-schema";

export const neighborGroupsRouter = Router();

function userOf(res: Response): string {
  const userId: string | undefined = res.locals.userId;
  if (!userId) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return userId;
}

/** 새그룹. Names are unique per user; the limit keeps the group list on one screen. */
neighborGroupsRouter.post("/", idempotent, async (req, res) => {
  const me = userOf(res);
  const { name } = parseInput(GroupBody, req.body);
  const count = await env.DB.prepare("SELECT count(*) AS n FROM neighbor_groups WHERE user_id = ?").bind(me).first<{ n: number }>();
  if ((count?.n ?? 0) >= GROUPS_MAX) throw new ApiError(400, "VALIDATION_FAILED", `그룹은 ${GROUPS_MAX}개까지 만들 수 있습니다.`);
  const group: NeighborGroup = { id: crypto.randomUUID(), name };
  const write = env.DB.prepare("INSERT INTO neighbor_groups (id, user_id, name) VALUES (?, ?, ?) ON CONFLICT(user_id, name) DO NOTHING").bind(
    group.id,
    me,
    name,
  );
  if (!(await saveOnce(res, [write], group, { status: 201 }))) throw new ApiError(409, "CONFLICT", "같은 이름의 그룹이 있습니다.");
});
