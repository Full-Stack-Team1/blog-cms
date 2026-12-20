// 댓글 관리·휴지통 API (#266, button_action.md 8-13), mounted at /api/manage/comments.
// The comments, replies and 문장 의견 (#622) on my posts (published, not in the trash, any visibility), mine included. The
// trash is what I deleted (deleted_by = me); one its writer or an admin deleted is not mine to bring back. No table of its
// own: the trash is deleted_at·deleted_by of each table (0013, 0046). Writes need Idempotency-Key and change all the ids or none.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { ManageCommentPage } from "@api/comments";
import { requireUser } from "../http/auth";
import { idempotent, mustHaveChanged, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { commentNotFound } from "./comments-schema";
import {
  MANAGE_COMMENTS_PAGE_SIZE,
  ManageCommentIdsBody,
  parseManageCommentsQuery,
  reportPending,
  toManageComment,
  type ManageCommentRow,
} from "./manage-comments-schema";
import {
  DELETE_LIKES_SQL,
  PICKED_OPINIONS_SQL,
  deleteBlockedSql,
  deleteSql,
  manageListSql,
  restoreSql,
  trashSql,
  type ManagedTable,
} from "./manage-comments-sql";

export const manageCommentsRouter = Router();

manageCommentsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const query = parseManageCommentsQuery(req.query as Record<string, unknown>);
  const sql = manageListSql(query.trash, query.view);
  const search = query.q ?? "";
  const [count, page] = await env.DB.batch([
    env.DB.prepare(sql.count).bind(me, search),
    env.DB.prepare(sql.page).bind(me, search, MANAGE_COMMENTS_PAGE_SIZE, (query.page - 1) * MANAGE_COMMENTS_PAGE_SIZE),
  ]);
  const data: ManageCommentPage = {
    items: ((page?.results ?? []) as ManageCommentRow[]).map(toManageComment),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page: query.page,
    pageSize: MANAGE_COMMENTS_PAGE_SIZE,
  };
  ok(res, data);
});

type Group = { table: ManagedTable; list: string; n: number };

/** The picked ids by table. An id in neither counts as a comment, whose write then changes nothing (404). */
async function groupsOf(ids: string[]): Promise<Group[]> {
  const { results } = await env.DB.prepare(PICKED_OPINIONS_SQL).bind(JSON.stringify(ids)).all<{ id: string }>();
  const opinions = new Set(results.map((r) => r.id));
  const group = (table: ManagedTable, own: string[]): Group => ({ table, list: JSON.stringify(own), n: own.length });
  return [group("comments", ids.filter((id) => !opinions.has(id))), group("post_opinions", [...opinions])].filter((g) => g.n > 0);
}

/** One batch for both tables: a table whose ids are not all in the right state undoes the other one too. */
const saveGroups = (res: Response, groups: Group[], writesOf: (group: Group) => D1PreparedStatement[]) =>
  saveOnce(res, groups.flatMap((g, i) => [...(i > 0 ? [mustHaveChanged()] : []), ...writesOf(g)]), null);

manageCommentsRouter.post("/trash", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  const now = new Date().toISOString();
  if (!(await saveGroups(res, await groupsOf(ids), (g) => [env.DB.prepare(trashSql(g.table)).bind(g.list, me, g.n, now)]))) throw commentNotFound();
});

manageCommentsRouter.post("/restore", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  if (!(await saveGroups(res, await groupsOf(ids), (g) => [env.DB.prepare(restoreSql(g.table)).bind(g.list, me, g.n)]))) throw commentNotFound();
});

/** 영구 삭제: with the replies under a first row and the likes; 404 for an id not in my trash, 409 while one is reported. */
manageCommentsRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(ManageCommentIdsBody, req.body);
  const groups = await groupsOf(ids);
  const done = await saveGroups(res, groups, (g) => [
    ...(g.table === "comments" ? [env.DB.prepare(DELETE_LIKES_SQL).bind(g.list)] : []),
    env.DB.prepare(deleteSql(g.table)).bind(g.list, me, g.n),
  ]);
  if (done) return;
  // Nothing was deleted: tell a pending report apart from an id that is not in my trash.
  const blocked = await env.DB.batch<{ hit: number }>(groups.map((g) => env.DB.prepare(deleteBlockedSql(g.table)).bind(g.list, me, g.n)));
  throw blocked.some((b) => b.results[0]?.hit === 1) ? reportPending() : commentNotFound();
});
