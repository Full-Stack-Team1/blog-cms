// 태그 API (button_action.md 1-3 "태그"). One post_tags row is one tag of one post.
// GET /api/tags is my blog's tags; GET /api/blogs/:userId/tags is any blog's tags, public posts only for others (8-1).
// Only published, not deleted posts count. Publishing and editing replace a post's tags with replaceTagWrites.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { TagCount, TagSort } from "@api/posts";
import { optionalUser, requireUser } from "../http/auth";
import { ok } from "../http/response";
import { readableSql, readableValues } from "./posts-schema";
import { TAG_LIST_MAX, parseBlogUserId, parseTagSort } from "./tags-schema";

/**
 * The two statements that replace a post's tags. Put them before the post's own UPDATE in the same saveOnce batch:
 * the UPDATE (author and revision checked) must be last, so a failed save undoes the tags too.
 * The tags travel as one JSON value read by json_each, so any number of tags binds 3 values (D1 allows 100 per query).
 * The INSERT adds nothing when the post does not exist, so a missing post is the UPDATE's 0 rows (404), not a foreign key error (500).
 */
export function replaceTagWrites(postId: string, tags: string[]): D1PreparedStatement[] {
  return [
    env.DB.prepare("DELETE FROM post_tags WHERE post_id = ?").bind(postId),
    env.DB.prepare(
      "INSERT INTO post_tags (post_id, tag) SELECT ?, value FROM json_each(?) WHERE EXISTS (SELECT 1 FROM posts WHERE id = ?)",
    ).bind(postId, JSON.stringify(tags), postId),
  ];
}

/** Tags of one blog with their post counts, over the posts the viewer may read (canRead, 8-1·#245; the owner reads all). */
async function tagCounts(authorId: string, viewer: string | null, sort: TagSort): Promise<TagCount[]> {
  const order = sort === "popular" ? "count DESC, t.tag ASC" : "t.tag ASC";
  const { results } = await env.DB.prepare(
    `SELECT t.tag AS tag, count(*) AS count
       FROM post_tags t JOIN posts p ON p.id = t.post_id
      WHERE p.author_id = ? AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.kind = 'post' AND ${readableSql("p")}
      GROUP BY t.tag ORDER BY ${order} LIMIT ?`,
  )
    .bind(authorId, ...readableValues(viewer), TAG_LIST_MAX)
    .all<TagCount>();
  return results;
}

export const tagsRouter = Router();

/** 내 블로그 태그 (발행 창 추천, 글 관리 태그 검색). */
tagsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  ok(res, await tagCounts(me, me, parseTagSort(req.query.sort)));
});

/** Mounted at /api/blogs/:userId/tags, so the router needs the parent's :userId. */
export const blogTagsRouter = Router({ mergeParams: true });

/** 블로그 사이드바 태그 모듈. The owner sees every published post's tags; others the tags of posts they may read (#245). */
blogTagsRouter.get("/", async (req, res) => {
  const userId = parseBlogUserId(String((req.params as { userId?: string }).userId));
  const viewer = optionalUser(res);
  ok(res, await tagCounts(userId, viewer, parseTagSort(req.query.sort)));
});
