// 문장 의견과 토론 API (문단 하이라이트, #610, button_action.md 8-20). Types in /api/opinions.ts.
// postOpinionsRouter is mounted at /api/posts/:postId/opinions (list, write) and opinionsRouter at /api/opinions (delete).
// The same rules as comments (comments.ts): reading follows the post (404 when it cannot be read); writing needs 댓글 허용,
// the owner's 댓글 쓰기 권한, no 활동정지, no 금칙어, and goes through the owner's spam filters.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { OpinionPage } from "@api/opinions";
import type { PostVisibility } from "@api/posts";
import { optionalUser, requireAdmin, requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { refuseSanctioned } from "../http/sanctions";
import { parseInput } from "../http/validate";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { canWriteComment, commentAudienceDenied, commentNotifyTargets, commentsClosed, replyNotifyWriter, type ParentRow } from "./comments-schema";
import { refuseBanned } from "./moderation";
import {
  CreateOpinionBody,
  INSERT_OPINION_SQL,
  OPINION_PAGE_SIZE,
  OPINION_REPLIES_SQL,
  opinionNotFound,
  opinionParentNotFound,
  opinionTopsSql,
  parseOpinionId,
  quoteIsInPost,
  quoteNotInPost,
  toOpinion,
  toOpinionPage,
  type OpinionRow,
} from "./post-opinions-schema";
import { canRead, neighborColumns, parsePostId, postNotFound, type NeighborFlags } from "./posts-schema";
import { caughtBy } from "./spam-filters-schema";

interface PostRow extends NeighborFlags {
  author_id: string;
  visibility: PostVisibility;
  allow_comment: number;
  plain_text: string;
}

const LIVE_POST = "status = 'PUBLISHED' AND deleted_at IS NULL";
const first = <T>(result: D1Result | undefined) => (result?.results as T[] | undefined)?.[0];
const postOf = (postId: string, viewer: string | null, withText: boolean) =>
  env.DB.prepare(`SELECT author_id, visibility, allow_comment, ${withText ? "plain_text" : "'' AS plain_text"}, ${neighborColumns("posts")} FROM posts WHERE id = ? AND ${LIVE_POST}`)
    .bind(viewer, viewer, postId);
const settingsOf = (postId: string) =>
  env.DB.prepare("SELECT settings FROM blog_settings WHERE user_id = (SELECT author_id FROM posts WHERE id = ?)").bind(postId);
const commentSettings = (row: { settings: string } | undefined) => withDefaults(row ? (JSON.parse(row.settings) as SavedSettings) : null).comments;

/** Mounted at /api/posts/:postId/opinions, so the router needs the parent's :postId. */
export const postOpinionsRouter = Router({ mergeParams: true });
const postIdOf = (params: unknown) => parsePostId(String((params as { postId?: string }).postId), postNotFound);

postOpinionsRouter.get("/", async (req, res) => {
  const viewer = optionalUser(res);
  const postId = postIdOf(req.params);
  const cursor = cursorParam(req.query.cursor);
  const [postResult, settingsResult, topsResult, roleResult] = await env.DB.batch([
    postOf(postId, viewer, false),
    settingsOf(postId),
    env.DB.prepare(opinionTopsSql(cursor !== null)).bind(postId, ...(cursor ? [cursor.at, cursor.id] : []), OPINION_PAGE_SIZE + 1),
    ...(viewer ? [env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(viewer)] : []),
  ]);
  const post = first<PostRow>(postResult);
  if (!post || !canRead(post, viewer, false)) throw postNotFound();
  const tops = (topsResult?.results ?? []) as unknown as OpinionRow[];
  const ids = tops.slice(0, OPINION_PAGE_SIZE).map((t) => t.id);
  const replies = ids.length ? (await env.DB.prepare(OPINION_REPLIES_SQL).bind(postId, JSON.stringify(ids)).all<OpinionRow>()).results : [];
  const { threads, nextCursor } = toOpinionPage(tops, replies, post.author_id, { id: viewer, isAdmin: first<{ role: string }>(roleResult)?.role === "admin" });
  const audience = commentSettings(first<{ settings: string }>(settingsResult)).commentAudience;
  const canWrite = viewer !== null && post.allow_comment === 1 && canWriteComment(audience, viewer, post);
  ok(res, { threads, canWrite } satisfies OpinionPage, { nextCursor });
});

postOpinionsRouter.post("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me);
  const postId = postIdOf(req.params);
  const { text, anchor, parentId } = parseInput(CreateOpinionBody, req.body);
  await refuseBanned(text);
  const [postResult, userResult, settingsResult, filtersResult, parentResult] = await env.DB.batch([
    postOf(postId, me, anchor !== undefined),
    env.DB.prepare("SELECT nickname, login_id FROM users WHERE id = ?").bind(me),
    settingsOf(postId),
    env.DB.prepare("SELECT filters FROM comment_spam_filters WHERE user_id = (SELECT author_id FROM posts WHERE id = ?)").bind(postId),
    // The opinion answered, live and on this post, with its writer's neighbour columns for the notification check.
    ...(parentId
      ? [env.DB.prepare(
          `SELECT o.id, o.parent_id, o.user_id,
                  EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = o.user_id AND nb.target_id = p.author_id) AS viewer_follows,
                  EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = p.author_id AND nb.target_id = o.user_id) AS author_follows
             FROM post_opinions o JOIN posts p ON p.id = o.post_id
            WHERE o.id = ? AND o.post_id = ? AND o.deleted_at IS NULL`,
        ).bind(parentId, postId)]
      : []),
  ]);
  const post = first<PostRow>(postResult);
  if (!post || !canRead(post, me, false)) throw postNotFound();
  if (post.allow_comment !== 1) throw commentsClosed();
  const { commentAudience, spamToTrash } = commentSettings(first<{ settings: string }>(settingsResult));
  if (!canWriteComment(commentAudience, me, post)) throw commentAudienceDenied();
  if (anchor && !quoteIsInPost(post.plain_text, anchor.quote)) throw quoteNotInPost();
  const parent = first<ParentRow>(parentResult);
  if (parentId && !parent) throw opinionParentNotFound();
  const writer = first<{ nickname: string | null; login_id: string | null }>(userResult);
  const spam = caughtBy(spamToTrash, post.author_id, me, first<{ filters: string }>(filtersResult)?.filters, { text, ip: req.get("cf-connecting-ip") ?? null, writer });
  const blocked = spam.length > 0;

  const row: OpinionRow = {
    id: crypto.randomUUID(),
    post_id: postId,
    user_id: me,
    parent_id: parent ? parent.parent_id ?? parent.id : null,
    quote: anchor?.quote ?? "",
    before_text: anchor?.before ?? "",
    after_text: anchor?.after ?? "",
    text,
    created_at: new Date().toISOString(),
    deleted_at: null,
    nickname: writer?.nickname ?? null,
  };
  // A caught opinion is saved as deleted and tells nobody; the writer still gets the usual 201 (the same as comments, #329).
  const write = env.DB.prepare(INSERT_OPINION_SQL).bind(
    row.id, postId, me, row.parent_id, row.quote, row.before_text, row.after_text, text, row.created_at,
    blocked ? row.created_at : null, blocked ? post.author_id : null, blocked ? JSON.stringify(spam) : null,
    postId, row.parent_id, row.parent_id, postId,
  );
  // The bell shows it as a comment notification: it opens the same post (no new kind, the notifications table is unchanged).
  const targets = blocked ? [] : commentNotifyTargets(me, post.author_id, parent ? replyNotifyWriter(parent, post) : null);
  const notify = targets.map((userId) =>
    env.DB.prepare("INSERT INTO notifications (id, user_id, kind, actor_id, post_id) VALUES (?, ?, 'comment', ?, ?)").bind(crypto.randomUUID(), userId, me, postId),
  );
  if (await saveOnce(res, [...notify, write], toOpinion(row, post.author_id, { id: me, isAdmin: false }), { status: 201 })) return;
  throw postNotFound();
});

export const opinionsRouter = Router();

/** 의견 지우기: the writer, the post's owner, or an admin; 404 before 403, like comments. Replies stay. */
opinionsRouter.delete("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parseOpinionId(String(req.params.id));
  const row = await env.DB.prepare(
    `SELECT o.user_id, p.author_id, p.visibility, ${neighborColumns("p")}
       FROM post_opinions o JOIN posts p ON p.id = o.post_id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
      WHERE o.id = ? AND o.deleted_at IS NULL`,
  ).bind(me, me, id).first<NeighborFlags & { user_id: string; author_id: string; visibility: PostVisibility }>();
  if (!row || !canRead(row, me, false)) throw opinionNotFound();
  if (me !== row.user_id && me !== row.author_id) await requireAdmin(res, env.DB);
  const write = env.DB.prepare("UPDATE post_opinions SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL").bind(new Date().toISOString(), me, id);
  if (!(await saveOnce(res, [write], null))) throw opinionNotFound();
});
