// 글 휴지통 (약관 제9조: 지운 글은 30일 보관, 그 안에는 복구, 지나면 자동으로 완전 삭제).
// 민성 님 유저 시나리오 A "글 삭제와 휴지통"에서 찾은 후보: 지우기(DELETE /api/posts)는 deleted_at만 남기고, 휴지통 목록·복구·
// 30일 뒤 삭제가 없었다.
// - GET /api/manage/trash?page=&q=: 내가 지운 글(글·공지·페이지), 지운 때 최근 순, 한 쪽 20개. purgeAt = 완전 삭제될 때.
// - GET /api/manage/trash/:id: 지운 글 하나의 본문(되살리기 전에 읽어 보기). 내 휴지통 글이 아니면 404.
// - POST /api/manage/trash/restore { ids }: 되살린다. 하나라도 내 휴지통 글이 아니면 아무것도 바꾸지 않고 404.
// - DELETE /api/manage/trash { ids }: 30일을 기다리지 않고 바로 완전 삭제한다(되돌릴 수 없음). 404 규칙은 복구와 같다.
// - purgeOldTrash (scheduled.ts, 1시간마다): 지운 지 30일이 지난 글과 그 글에만 딸린 줄을 지운다. 사진·파일은 post_media 줄이
//   사라지면 media-cleanup이 7일 뒤 R2에서 지운다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PostTrashDetail, PostTrashItem, PostTrashPage, PostTrashPurged, PostTrashRestored } from "@api/posts";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { DeletePostsBody, parseManageListQuery, parsePostId } from "./posts-schema";
import { purgeAtOf, purgeBefore } from "./post-trash-schema";

const TRASH_PAGE_SIZE = 20;
/** 한 번에 완전 삭제하는 글 수(작업 하나가 너무 길어지지 않게; 남은 글은 다음 시간에). */
const PURGE_BATCH = 50;

const trashNotFound = () => new ApiError(404, "NOT_FOUND", "휴지통에 없는 글이 있어요.");

interface TrashRow { id: string; title: string; kind: string; is_notice: number; deleted_at: string }
const TRASH_COLUMNS = "id, title, kind, is_notice, deleted_at";
const toItem = (r: TrashRow): PostTrashItem => ({
  id: r.id,
  title: r.title,
  kind: r.kind === "page" ? "page" : r.is_notice === 1 ? "notice" : "post",
  deletedAt: r.deleted_at,
  purgeAt: purgeAtOf(r.deleted_at),
});

export const managePostTrashRouter = Router();

managePostTrashRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const { page, q } = parseManageListQuery(req.query);
  const where = ["author_id = ?", "status = 'PUBLISHED'", "deleted_at IS NOT NULL"];
  const values: (string | number)[] = [me];
  if (q !== undefined) {
    where.push("instr(lower(title), lower(?)) > 0");
    values.push(q);
  }
  const filter = where.join(" AND ");
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM posts WHERE ${filter}`).bind(...values),
    env.DB.prepare(`SELECT ${TRASH_COLUMNS} FROM posts WHERE ${filter} ORDER BY deleted_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...values, TRASH_PAGE_SIZE, (page - 1) * TRASH_PAGE_SIZE),
  ]);
  const data: PostTrashPage = {
    items: ((rows?.results ?? []) as TrashRow[]).map(toItem),
    total: ((count?.results ?? [])[0] as { n: number } | undefined)?.n ?? 0,
    page,
    pageSize: TRASH_PAGE_SIZE,
  };
  ok(res, data);
});

managePostTrashRouter.get("/:id", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), trashNotFound);
  const row = await env.DB.prepare(
    `SELECT ${TRASH_COLUMNS}, content FROM posts WHERE id = ? AND author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NOT NULL`,
  ).bind(id, me).first<TrashRow & { content: string }>();
  if (!row) throw trashNotFound();
  const data: PostTrashDetail = { ...toItem(row), doc: JSON.parse(row.content) as PostTrashDetail["doc"] };
  ok(res, data);
});

managePostTrashRouter.post("/restore", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  const list = JSON.stringify([...new Set(ids)]);
  const mine = "author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NOT NULL AND id IN (SELECT value FROM json_each(?))";
  const now = new Date().toISOString();
  // The count check sits in the one UPDATE: any id that is not in my trash makes it change nothing (404).
  const restore = env.DB.prepare(
    `UPDATE posts SET deleted_at = NULL, updated_at = ? WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = (SELECT count(*) FROM json_each(?))`,
  ).bind(now, me, list, me, list, list);
  const data: PostTrashRestored = { restored: new Set(ids).size };
  if (!(await saveOnce(res, [restore], data))) throw trashNotFound();
});

/** Tables whose rows belong to one post only (other tables keep their own copy or show a missing post as gone). */
const POST_ROWS = ["post_tags", "post_media", "post_likes", "post_reads", "post_revisions", "post_schedule_cancels", "bookmarks", "notifications"];

/** Removes the posts an id subquery picks, with their comments, likes, tags and the rest. posts itself is last: the other rows need it to be found. */
const purgeStatements = (db: D1Database, ids: string, values: (string | number)[]): D1PreparedStatement[] => [
  db.prepare(`DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE post_id IN ${ids})`).bind(...values),
  db.prepare(`DELETE FROM comments WHERE post_id IN ${ids}`).bind(...values),
  ...POST_ROWS.map((table) => db.prepare(`DELETE FROM ${table} WHERE post_id IN ${ids}`).bind(...values)),
  db.prepare(`DELETE FROM posts WHERE id IN ${ids}`).bind(...values),
];

managePostTrashRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  const list = JSON.stringify(ids);
  const mine = "author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NOT NULL AND id IN (SELECT value FROM json_each(?))";
  // Picks nothing unless every id is in my trash, so one wrong id leaves all of them (404).
  const picked = `(SELECT id FROM posts WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = ?)`;
  const data: PostTrashPurged = { purged: ids.length };
  if (!(await saveOnce(res, purgeStatements(env.DB, picked, [me, list, me, list, ids.length]), data))) throw trashNotFound();
});

/** Hourly: posts deleted more than 30 days ago (TRASH_DAYS), with their comments, likes, tags and the rest, are removed for good. */
export async function purgeOldTrash(db: D1Database, nowIso: string): Promise<number> {
  const before = purgeBefore(nowIso);
  const { results } = await db
    .prepare("SELECT id FROM posts WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at LIMIT ?")
    .bind(before, PURGE_BATCH)
    .all<{ id: string }>();
  if (results.length === 0) return 0;
  const list = JSON.stringify(results.map((r) => r.id));
  // Every statement checks the trash again (one batch is one transaction), so a post restored after the SELECT keeps
  // everything.
  const ids = "(SELECT id FROM posts WHERE id IN (SELECT value FROM json_each(?)) AND deleted_at IS NOT NULL AND deleted_at < ?)";
  await db.batch(purgeStatements(db, ids, [list, before]));
  return results.length;
}
