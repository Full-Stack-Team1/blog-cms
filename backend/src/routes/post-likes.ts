// 글 공감 ♡ (button_action.md 8-4, 공동작업규칙 4절 2026-12-09 배분 최성원). Types in /api/likes.ts.
// postLikeRouter is mounted at /api/posts next to postsRouter (POST·DELETE /:id/like; postsRouter has no such path),
// postCountsRouter at /api/post-counts (♡ and 💬 numbers of several posts at once, for the lists). posts.ts is not changed.
// A like follows the post's reading rule (canRead): a missing, draft, trashed or unreadable post is 404.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { PostVisibility } from "@api/posts";
import type { PostLikeState } from "@api/likes";
import { optionalUser, requireUser } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { canRead, neighborColumns, parsePostId, postNotFound, type NeighborFlags } from "./posts-schema";
import { likesClosed, parseLikeIds, toPostCounts, type LikeCountRow } from "./post-likes-schema";

const LIVE_POST = "p.status = 'PUBLISHED' AND p.deleted_at IS NULL";
/** The like count and whether the viewer liked it, both through post_likes' primary key. Binds one value: the viewer. */
const LIKE_COLUMNS =
  "(SELECT count(*) FROM post_likes l WHERE l.post_id = p.id) AS like_count, " +
  "EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked, " +
  // Comments and replies not deleted (comments_post_parent_created starts with post_id).
  "(SELECT count(*) FROM comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL) AS comment_count";

interface LikePostRow extends LikeCountRow, NeighborFlags {
  author_id: string;
  visibility: PostVisibility;
  allow_like: number;
}

/** The post with its likes when the viewer can read it, else the same 404 as a missing post (8-1). */
async function findPost(id: string, viewer: string | null): Promise<LikePostRow> {
  const row = await env.DB.prepare(
    `SELECT p.id, p.author_id, p.visibility, p.allow_like, ${LIKE_COLUMNS}, ${neighborColumns("p")} FROM posts p WHERE p.id = ? AND ${LIVE_POST}`,
  )
    .bind(viewer, viewer, viewer, id)
    .first<LikePostRow>();
  if (!row || !canRead(row, viewer, false)) throw postNotFound();
  return row;
}

export const postLikeRouter = Router();

/**
 * 공감 누르기(like = true)·취소(false). Liking twice or taking back a missing like is not an error: it answers the state
 * as it is, without a write. A post with 공감 허용 off (allow_like = 0) refuses a new like (403); taking one back works.
 * likeCount is the count read just before plus or minus this one like (a like by someone else at the same moment shows
 * on the next read). Liking my own post is allowed and tells nobody.
 * 알림 (8-9 "님이 글에 공감했어요."): a new like tells the author once per person per post — liking again after taking it
 * back does not make another one. It is written before the like in the same batch, so a like not saved takes it back.
 */
async function setLike(res: Response, rawId: string, like: boolean): Promise<void> {
  const me = requireUser(res);
  const id = parsePostId(rawId, postNotFound);
  const post = await findPost(id, me);
  const state = (row: LikeCountRow): PostLikeState => ({ liked: row.liked === 1, likeCount: row.like_count });
  if ((post.liked === 1) === like) return void ok(res, state(post));
  if (like && post.allow_like !== 1) throw likesClosed();

  const writes = like
    ? [
        ...(post.author_id === me
          ? []
          : [
              env.DB.prepare(
                `INSERT INTO notifications (id, user_id, kind, actor_id, post_id) SELECT ?, ?, 'like', ?, ?
                  WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ? AND kind = 'like' AND actor_id = ? AND post_id = ?)`,
              ).bind(crypto.randomUUID(), post.author_id, me, id, post.author_id, me, id),
            ]),
        env.DB.prepare(
          `INSERT OR IGNORE INTO post_likes (post_id, user_id)
           SELECT ?, ? WHERE EXISTS (SELECT 1 FROM posts p WHERE p.id = ? AND ${LIVE_POST} AND p.allow_like = 1)`,
        ).bind(id, me, id),
      ]
    : [env.DB.prepare("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?").bind(id, me)];
  const next: PostLikeState = { liked: like, likeCount: Math.max(0, post.like_count + (like ? 1 : -1)) };
  if (await saveOnce(res, writes, next)) return;
  // Nothing changed: the same like sent twice at once (answer the state now), or the post went away (404) or closed (403).
  const now = await findPost(id, me);
  if (like && now.liked !== 1 && now.allow_like !== 1) throw likesClosed();
  ok(res, state(now));
}

postLikeRouter.post("/:id/like", idempotent, async (req, res) => setLike(res, String(req.params.id), true));
postLikeRouter.delete("/:id/like", idempotent, async (req, res) => setLike(res, String(req.params.id), false));

export const postCountsRouter = Router();

/** GET /api/post-counts?ids=a,b,c: ♡ and 💬 numbers for a list page or the feed in one request. No sign-in needed. */
postCountsRouter.get("/", async (req, res) => {
  const viewer = optionalUser(res);
  const ids = parseLikeIds(req.query.ids);
  // The ids travel as one JSON value read by json_each, so 50 ids bind 3 values (D1 allows 100 per query).
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.author_id, p.visibility, p.allow_like, ${LIKE_COLUMNS}, ${neighborColumns("p")},
            EXISTS (SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.post_id = p.id) AS bookmarked
       FROM posts p WHERE p.id IN (SELECT value FROM json_each(?)) AND ${LIVE_POST}`,
  )
    .bind(viewer, viewer, viewer, viewer, JSON.stringify(ids))
    .all<LikePostRow>();
  ok(res, toPostCounts(ids, results.filter((row) => canRead(row, viewer, false))));
});
