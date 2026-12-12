// 댓글·답글 API (명세 (2)-필수2, button_action.md 8-3, #140).
// postCommentsRouter is mounted at /api/posts/:postId/comments (list, write) and commentsRouter at /api/comments (edit, delete).
// A comment follows its post's reading rule (8-1): only a published, not deleted post the viewer can read, otherwise 404.
// Writes need Idempotency-Key. Deleting only records deleted_at·deleted_by; the row and its text stay for 8-13.
// 댓글 좋아요 (#261): POST/DELETE /api/comments/:id/like, and likeCount·liked on every comment.
import { refuseSanctioned } from "../http/sanctions";
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PostVisibility } from "@api/posts";
import { optionalUser, requireAdmin, requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  COMMENT_PAGE_SIZE,
  CreateCommentBody,
  canWriteComment,
  commentAudienceDenied,
  EditCommentBody,
  commentNotFound,
  commentNotifyTargets,
  commentsClosed,
  notMyComment,
  parentNotFound,
  parseCommentId,
  replyNotifyWriter,
  replyRoot,
  toComment,
  toCommentPage,
  type CommentRow,
  type ParentRow,
} from "./comments-schema";
import type { CommentLikeState } from "@api/comments";
import { canRead, neighborColumns, parsePostId, postNotFound, type NeighborFlags } from "./posts-schema";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { caughtBy } from "./spam-filters-schema";
import { refuseBanned } from "./moderation";

/** The post owner's settings and spam filters, for a statement batch (blog_settings is another area's table, read only). */
const ownerSettingsOf = (postId: string) =>
  env.DB.prepare("SELECT settings FROM blog_settings WHERE user_id = (SELECT author_id FROM posts WHERE id = ?)").bind(postId);
const ownerFiltersOf = (postId: string) =>
  env.DB.prepare("SELECT filters FROM comment_spam_filters WHERE user_id = (SELECT author_id FROM posts WHERE id = ?)").bind(postId);
const first = <T>(result: D1Result | undefined) => (result?.results as T[] | undefined)?.[0];

interface PostRow extends NeighborFlags {
  author_id: string;
  visibility: PostVisibility;
  allow_comment: number;
}

/** Published and not in the trash: the same rule as reading a post (GET /api/posts/:id). */
const LIVE_POST = "status = 'PUBLISHED' AND deleted_at IS NULL";
/** The post with the neighbour columns canRead needs for neighbor·mutual posts (#245). */
const postOf = (postId: string, viewer: string | null) =>
  env.DB.prepare(`SELECT author_id, visibility, allow_comment, ${neighborColumns("posts")} FROM posts WHERE id = ? AND ${LIVE_POST}`)
    .bind(viewer, viewer, postId);
/**
 * The comment [답글] was pressed on, live and on this post, with the neighbour columns canRead needs for its writer
 * (the same meaning as neighborColumns, the writer as viewer). No extra binds: the writer comes from the row (#322).
 */
const parentOf = (parentId: string, postId: string) =>
  env.DB.prepare(
    `SELECT c.id, c.parent_id, c.user_id,
            EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = c.user_id AND nb.target_id = p.author_id) AS viewer_follows,
            EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = p.author_id AND nb.target_id = c.user_id) AS author_follows
       FROM comments c JOIN posts p ON p.id = c.post_id
      WHERE c.id = ? AND c.post_id = ? AND c.deleted_at IS NULL`,
  ).bind(parentId, postId);
/** A comment with its writer's nickname. users is another area's table, read without a foreign key. */
const COMMENT_COLUMNS = "c.id, c.post_id, c.user_id, c.parent_id, c.text, c.created_at, c.updated_at, c.deleted_at, u.nickname";
/**
 * The like count and whether the viewer liked it (#261), both found through comment_likes' primary key.
 * Binds one value, the viewer (null when signed out: `user_id = NULL` matches nothing), before the query's own values.
 */
const LIKE_COLUMNS =
  "(SELECT count(*) FROM comment_likes l WHERE l.comment_id = c.id) AS like_count, " +
  "EXISTS (SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = ?) AS liked";

/** The post when the viewer can read it, else the same 404 as a missing post (8-1: do not tell it exists). */
function readable(post: PostRow | null | undefined, viewer: string | null): PostRow {
  if (!post || !canRead(post, viewer, false)) throw postNotFound();
  return post;
}

/** Mounted at /api/posts/:postId/comments, so the router needs the parent's :postId. */
export const postCommentsRouter = Router({ mergeParams: true });

const postIdOf = (params: unknown) => parsePostId(String((params as { postId?: string }).postId), postNotFound);

/**
 * 댓글 목록: first comments oldest first, COMMENT_PAGE_SIZE per page, each with its replies. No sign-in needed.
 * The admin check for canDelete is one role read, only when signed in (not requireAdmin: nothing is refused here).
 */
postCommentsRouter.get("/", async (req, res) => {
  const viewer = optionalUser(res);
  const postId = postIdOf(req.params);
  const cursor = cursorParam(req.query.cursor);
  const [postResult, roleResult] = await env.DB.batch([
    postOf(postId, viewer),
    ...(viewer ? [env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(viewer)] : []),
  ]);
  const post = readable((postResult?.results as PostRow[] | undefined)?.[0], viewer);
  const isAdmin = (roleResult?.results as { role: string }[] | undefined)?.[0]?.role === "admin";

  const after = cursor ? "AND (c.created_at, c.id) > (?, ?)" : "";
  const { results: tops } = await env.DB.prepare(
    `SELECT ${COMMENT_COLUMNS}, ${LIKE_COLUMNS} FROM comments c LEFT JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ? AND c.parent_id IS NULL ${after}
        AND (c.deleted_at IS NULL OR EXISTS (
              SELECT 1 FROM comments r WHERE r.post_id = c.post_id AND r.parent_id = c.id AND r.deleted_at IS NULL))
      ORDER BY c.created_at, c.id LIMIT ?`,
  )
    .bind(viewer, ...(cursor ? [postId, cursor.at, cursor.id] : [postId]), COMMENT_PAGE_SIZE + 1)
    .all<CommentRow>();
  const pageIds = tops.slice(0, COMMENT_PAGE_SIZE).map((top) => top.id);
  // The page's ids travel as one JSON value read by json_each, so 50 ids bind 3 values (D1 allows 100 per query).
  const { results: replies } = pageIds.length
    ? await env.DB.prepare(
        `SELECT ${COMMENT_COLUMNS}, ${LIKE_COLUMNS} FROM comments c LEFT JOIN users u ON u.id = c.user_id
          WHERE c.post_id = ? AND c.parent_id IN (SELECT value FROM json_each(?)) AND c.deleted_at IS NULL
          ORDER BY c.created_at, c.id`,
      )
        .bind(viewer, postId, JSON.stringify(pageIds))
        .all<CommentRow>()
    : { results: [] as CommentRow[] };

  const { items, nextCursor } = toCommentPage(tops, replies, post.author_id, { id: viewer, isAdmin });
  ok(res, items, { nextCursor });
});

/**
 * 댓글·답글 쓰기. A reply to a reply is saved under that reply's first comment (one level deep).
 * The INSERT checks the post and the first comment again, so a post closed or trashed after the checks above saves nothing.
 */
postCommentsRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  const postId = postIdOf(req.params);
  const { text, parentId } = parseInput(CreateCommentBody, req.body);
  await refuseBanned(text); // 금칙어(#436)
  const [postResult, userResult, settingsResult, filtersResult, parentResult] = await env.DB.batch([
    postOf(postId, me),
    env.DB.prepare("SELECT nickname, login_id FROM users WHERE id = ?").bind(me),
    // The post owner's 댓글 쓰기 권한 (#329) and spam filters (#329 ②).
    ownerSettingsOf(postId),
    ownerFiltersOf(postId),
    ...(parentId ? [parentOf(parentId, postId)] : []),
  ]);
  const post = readable((postResult?.results as PostRow[] | undefined)?.[0], me);
  if (post.allow_comment !== 1) throw commentsClosed();
  let root: string | null = null;
  let parentWriter: string | null = null;
  if (parentId) {
    const parent = (parentResult?.results as ParentRow[] | undefined)?.[0];
    if (!parent) throw parentNotFound();
    root = replyRoot(parent);
    parentWriter = replyNotifyWriter(parent, post);
  }
  // After the checks above, so a post the writer cannot read is still 404 (#329, 팀장 2026-12-10).
  const saved = (settingsResult?.results as { settings: string }[] | undefined)?.[0];
  const { commentAudience, spamToTrash } = withDefaults(saved ? (JSON.parse(saved.settings) as SavedSettings) : null).comments;
  if (!canWriteComment(commentAudience, me, post)) throw commentAudienceDenied();
  const writer = (userResult?.results as { nickname: string | null; login_id: string | null }[] | undefined)?.[0];
  const spam = caughtBy(spamToTrash, post.author_id, me, first<{ filters: string }>(filtersResult)?.filters, {
    text,
    ip: req.get("cf-connecting-ip") ?? null,
    writer,
  });
  const blocked = spam.length > 0;

  const now = new Date().toISOString();
  const row: CommentRow = {
    id: crypto.randomUUID(),
    post_id: postId,
    user_id: me,
    parent_id: root,
    text,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    nickname: writer?.nickname ?? null,
    like_count: 0,
    liked: 0,
  };
  // A caught comment goes straight to the owner's trash (deleted_by = the owner, so 댓글 휴지통 shows it) with the lists
  // that caught it. The writer still gets the usual 201, so a spammer cannot tell the filters apart.
  const write = env.DB.prepare(
    `INSERT INTO comments (id, post_id, user_id, parent_id, text, created_at, updated_at, deleted_at, deleted_by, spam)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM posts WHERE id = ? AND ${LIVE_POST} AND allow_comment = 1)
        AND (? IS NULL OR EXISTS (SELECT 1 FROM comments WHERE id = ? AND post_id = ? AND parent_id IS NULL))`,
  ).bind(
    row.id, postId, me, root, text, now, now,
    blocked ? now : null, blocked ? post.author_id : null, blocked ? JSON.stringify(spam) : null,
    postId, root, root, postId,
  );
  // 알림 (8-9 "님이 댓글을 남겼어요."): the post's writer and, for a reply, the writer of the comment answered
  // while they can still read the post (#322).
  // They go before the comment's INSERT in the same batch, so a comment that is not saved takes them back too.
  // A caught comment notifies nobody (#329 ②).
  const notify = (blocked ? [] : commentNotifyTargets(me, post.author_id, parentWriter)).map((userId) =>
    env.DB.prepare("INSERT INTO notifications (id, user_id, kind, actor_id, post_id) VALUES (?, ?, 'comment', ?, ?)")
      .bind(crypto.randomUUID(), userId, me, postId),
  );
  // The writer can always edit and delete what they just wrote.
  if (await saveOnce(res, [...notify, write], toComment(row, post.author_id, { id: me, isAdmin: false }), { status: 201 })) return;
  throw postNotFound();
});

export const commentsRouter = Router();

interface TargetRow extends CommentRow, NeighborFlags {
  post_owner: string;
  visibility: PostVisibility;
}

/** A live comment on a post the viewer can read, else 404 (one message for both, see parseCommentId). */
async function findComment(id: string, viewer: string): Promise<TargetRow> {
  const row = await env.DB.prepare(
    `SELECT ${COMMENT_COLUMNS}, ${LIKE_COLUMNS}, p.author_id AS post_owner, p.visibility, ${neighborColumns("p")}
       FROM comments c
       JOIN posts p ON p.id = c.post_id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
       LEFT JOIN users u ON u.id = c.user_id
      WHERE c.id = ? AND c.deleted_at IS NULL`,
  )
    .bind(viewer, viewer, viewer, id)
    .first<TargetRow>();
  if (!row || !canRead({ ...row, author_id: row.post_owner }, viewer, false)) throw commentNotFound();
  return row;
}

/**
 * 댓글 고치기: the writer only. No If-Match: the last save stays (like PATCH /api/me). Closing comments does not block it.
 * The edited text goes through the post owner's spam filters like a new comment (#375 정민성 리뷰), so "write clean,
 * then edit in the ad" is caught too: it goes to the owner's trash, and the writer still gets the usual 200.
 */
commentsRouter.patch("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  const id = parseCommentId(String(req.params.id));
  const { text } = parseInput(EditCommentBody, req.body);
  await refuseBanned(text); // 금칙어(#436)
  const target = await findComment(id, me);
  if (target.user_id !== me) throw notMyComment();
  const [settingsResult, filtersResult, userResult] = await env.DB.batch([
    ownerSettingsOf(target.post_id),
    ownerFiltersOf(target.post_id),
    env.DB.prepare("SELECT nickname, login_id FROM users WHERE id = ?").bind(me),
  ]);
  const savedSettings = first<{ settings: string }>(settingsResult);
  const { spamToTrash } = withDefaults(savedSettings ? (JSON.parse(savedSettings.settings) as SavedSettings) : null).comments;
  const spam = caughtBy(spamToTrash, target.post_owner, me, first<{ filters: string }>(filtersResult)?.filters, {
    text,
    ip: req.get("cf-connecting-ip") ?? null,
    writer: first<{ nickname: string | null; login_id: string | null }>(userResult),
  });
  const blocked = spam.length > 0;
  const now = new Date().toISOString();
  const write = env.DB.prepare(
    `UPDATE comments SET text = ?, updated_at = ?, deleted_at = ?, deleted_by = ?, spam = ?
      WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
  ).bind(
    text, now,
    blocked ? now : null, blocked ? target.post_owner : null, blocked ? JSON.stringify(spam) : null,
    id, me,
  );
  const saved = toComment({ ...target, text, updated_at: now }, target.post_owner, { id: me, isAdmin: false });
  // canDelete is true anyway: the writer may delete their own comment.
  if (!(await saveOnce(res, [write], saved))) throw commentNotFound();
});

/**
 * 댓글 지우기. Order (#140): ① missing or unreadable → 404 ② the writer or the post's owner → allowed
 * ③ anyone else → requireAdmin (403 for a normal user). 404 first, so a comment id of someone's private post never
 * answers 403 and tells that it exists.
 */
commentsRouter.delete("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parseCommentId(String(req.params.id));
  const target = await findComment(id, me);
  if (me !== target.user_id && me !== target.post_owner) await requireAdmin(res, env.DB);
  const write = env.DB.prepare("UPDATE comments SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL").bind(
    new Date().toISOString(),
    me,
    id,
  );
  if (!(await saveOnce(res, [write], null))) throw commentNotFound();
});

/**
 * 댓글 좋아요 누르기(like = true)·취소(false), #261. The same comments as editing (findComment: live comment, readable
 * post), else 404. Liking twice or taking back a missing like is not an error: it answers the state as it is, without
 * a write. likeCount is the count read just before plus or minus this one like; a like by someone else at the same
 * moment shows on the next list. Liking my own comment is allowed, and the post's allow_like·allow_comment do not apply.
 */
async function setLike(res: Parameters<typeof requireUser>[0], rawId: string, like: boolean): Promise<void> {
  const me = requireUser(res);
  const id = parseCommentId(rawId);
  const target = await findComment(id, me);
  const state = (row: TargetRow): CommentLikeState => ({ liked: row.liked === 1, likeCount: row.like_count });
  if ((target.liked === 1) === like) return void ok(res, state(target));
  const write = like
    ? env.DB.prepare(
        `INSERT OR IGNORE INTO comment_likes (comment_id, user_id)
         SELECT ?, ? WHERE EXISTS (SELECT 1 FROM comments WHERE id = ? AND deleted_at IS NULL)`,
      ).bind(id, me, id)
    : env.DB.prepare("DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?").bind(id, me);
  const next: CommentLikeState = { liked: like, likeCount: Math.max(0, target.like_count + (like ? 1 : -1)) };
  if (await saveOnce(res, [write], next)) return;
  // Nothing changed: the same like sent twice at once (answer the state now), or the comment was deleted (404).
  ok(res, state(await findComment(id, me)));
}

commentsRouter.post("/:id/like", idempotent, async (req, res) => setLike(res, String(req.params.id), true));
commentsRouter.delete("/:id/like", idempotent, async (req, res) => setLike(res, String(req.params.id), false));
