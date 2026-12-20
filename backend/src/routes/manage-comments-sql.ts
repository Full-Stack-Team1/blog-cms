// SQL of 댓글 관리 · 댓글 휴지통 · 차단된 글목록 (#266, #329 ②, button_action.md 8-13, 8-15) for comments and 문장 의견 (#622).
// Both tables have the same deleted_at · deleted_by · spam columns, so one list shows both. No Workers imports, so the
// statements are tested on a real SQLite.
import type { ManageCommentView } from "./manage-comments-schema";

/** The two tables an id of these lists may be in. */
export type ManagedTable = "comments" | "post_opinions";

/** One table's rows on my live posts. Filtered before the two are put together, so each side keeps using its own indexes. */
function arm(table: ManagedTable, where: string): string {
  const opinion = table === "post_opinions";
  const quote = opinion ? "CASE WHEN c.parent_id IS NULL THEN c.quote ELSE (SELECT quote FROM post_opinions WHERE id = c.parent_id) END" : "NULL";
  return `SELECT c.id, c.post_id, p.title AS post_title, c.parent_id, c.user_id, c.text, c.created_at, c.deleted_at, c.spam, ${quote} AS quote, ${opinion ? 1 : 0} AS opinion
       FROM ${table} c JOIN posts p ON p.id = c.post_id
      WHERE p.author_id = ?1 AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND ${where}`;
}

const page = (rows: string, replyCount: string) =>
  `SELECT l.*, u.nickname, ${replyCount} AS reply_count FROM (${rows}) l LEFT JOIN users u ON u.id = l.user_id
    ORDER BY l.created_at DESC, l.id DESC`;

/** In my trash: what I deleted. A row its writer or an admin deleted is not mine to bring back. */
const IN_TRASH = "c.deleted_at IS NOT NULL AND c.deleted_by = ?1";

/** What the owner sees under a first row: live replies and the ones in my trash. */
const replies = (table: ManagedTable) =>
  `(SELECT count(*) FROM ${table} r WHERE r.post_id = l.post_id AND r.parent_id = l.id AND (r.deleted_at IS NULL OR r.deleted_by = ?1))`;

/**
 * 목록. Binds: ?1 me, ?2 the search ('' for none), and for `page` ?3 limit, ?4 offset.
 * instr, not LIKE: D1 rejects a LIKE pattern over 50 bytes (#272), and % · _ stay letters.
 */
export function manageListSql(trash: boolean, view: ManageCommentView): { count: string; page: string } {
  const where = `${trash ? IN_TRASH : "c.deleted_at IS NULL"} AND (?2 = '' OR instr(lower(c.text), lower(?2)) > 0)`;
  const rows = [
    ...(view === "opinion" ? [] : [arm("comments", `${where}${view === "all" ? "" : ` AND c.parent_id IS ${view === "comment" ? "" : "NOT "}NULL`}`)]),
    ...(view === "all" || view === "opinion" ? [arm("post_opinions", where)] : []),
  ].join(" UNION ALL ");
  const replyCount = `CASE WHEN l.parent_id IS NOT NULL THEN 0 WHEN l.opinion = 1 THEN ${replies("post_opinions")} ELSE ${replies("comments")} END`;
  return { count: `SELECT count(*) AS n FROM (${rows})`, page: `${page(rows, replyCount)} LIMIT ?3 OFFSET ?4` };
}

const BLOCKED_ROWS = (["comments", "post_opinions"] as const).map((table) => arm(table, `c.spam IS NOT NULL AND ${IN_TRASH}`)).join(" UNION ALL ");
/** 차단된 글목록: the trash rows the spam filters put there. Binds: ?1 me, and for `page` ?2 limit, ?3 offset. */
export const BLOCKED_SQL = { count: `SELECT count(*) AS n FROM (${BLOCKED_ROWS})`, page: `${page(BLOCKED_ROWS, "0")} LIMIT ?2 OFFSET ?3` };

/** Which of the picked ids are opinions. Binds: the ids as one JSON value. */
export const PICKED_OPINIONS_SQL = "SELECT id FROM post_opinions WHERE id IN (SELECT value FROM json_each(?1))";

/** The picked ids, sent as one JSON value so 100 ids bind 1 value (D1 allows 100 per query), on my live posts, in the given state. */
const PICKED = "SELECT value FROM json_each(?1)";
const picked = (state: string) =>
  `id IN (${PICKED}) AND post_id IN (SELECT id FROM posts WHERE author_id = ?2 AND status = 'PUBLISHED' AND deleted_at IS NULL) AND ${state}`;
const LIVE = "deleted_at IS NULL";
const MY_TRASH = "deleted_at IS NOT NULL AND deleted_by = ?2";

// Every write also checks that all the picked ids are in the state, so one id that is not (someone else's, missing, in the
// other state) changes no row. Binds of all of them: ?1 the JSON list, ?2 me, ?3 how many ids; trash also ?4 the time.

export const trashSql = (table: ManagedTable) =>
  `UPDATE ${table} SET deleted_at = ?4, deleted_by = ?2 WHERE ${picked(LIVE)} AND (SELECT count(*) FROM ${table} WHERE ${picked(LIVE)}) = ?3`;

/** A restored row is no longer a blocked one: spam goes too, so it leaves 차단된 글목록 (#329 ②). */
export const restoreSql = (table: ManagedTable) =>
  `UPDATE ${table} SET deleted_at = NULL, deleted_by = NULL, spam = NULL
    WHERE ${picked(MY_TRASH)} AND (SELECT count(*) FROM ${table} WHERE ${picked(MY_TRASH)}) = ?3`;

/** The picked rows and every reply under them (live or deleted by anyone: without its first row it would show nowhere). */
const FAMILY = `id IN (${PICKED}) OR parent_id IN (${PICKED})`;
const reported = (table: ManagedTable) =>
  `EXISTS (SELECT 1 FROM reports r WHERE r.status = 'pending' AND r.target_type = 'comment' AND r.is_opinion = ${table === "post_opinions" ? 1 : 0}
             AND r.target_id IN (SELECT id FROM ${table} WHERE ${FAMILY}))`;

/** 영구 삭제: refused while a report on any of the rows is pending. */
export const deleteSql = (table: ManagedTable) =>
  `DELETE FROM ${table} WHERE (${FAMILY}) AND (SELECT count(*) FROM ${table} WHERE ${picked(MY_TRASH)}) = ?3 AND NOT ${reported(table)}`;

/** After a delete changed nothing: 1 when a pending report was the reason. The same binds. */
export const deleteBlockedSql = (table: ManagedTable) =>
  `SELECT (SELECT count(*) FROM ${table} WHERE ${picked(MY_TRASH)}) = ?3 AND ${reported(table)} AS hit`;

/** The likes of the comments a delete takes away. Binds: ?1 the JSON list. Opinions have no likes. */
export const DELETE_LIKES_SQL = `DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE ${FAMILY})`;
