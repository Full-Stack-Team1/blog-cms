// 사진 보기 (button_action.md 3-1, #125) and 글에 사진 묶기 (#136). mediaRouter is mounted at /api/media.
// 사진 올리기 POST /api/media/images does not come through Express: index.ts sends it to media-upload.ts, which reads
// the Workers Request natively (Express spent 150–440ms CPU on a 10MB body; 팀장님 2026-12-07).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { ApiError } from "../http/errors";
import { MEDIA_ID, photoAccess, type PhotoUse } from "./media-image";

const mediaNotFound = () => new ApiError(404, "NOT_FOUND", "사진을 찾을 수 없습니다.");

/**
 * "This photo is used outside posts" as an SQL expression on media m (블로그 프로필 사진·커버 …). It is 0 for now:
 * no table keeps such photos yet. 세웅님's profile-photo issue adds its table here (#136 댓글), and the clean-up job
 * (feat/backend-media-cleanup) must use this same expression so it never deletes a photo the profile shows.
 */
export const USED_OUTSIDE_POSTS = "0";

/**
 * The body's photos must all be images I uploaded. Part of the last write of saving a draft, publishing and editing,
 * like CATEGORY_OK, so a photo that is not mine (or not there) leaves 0 rows and undoes the whole batch (400).
 * Values: photoValues(me, ids). The ids are distinct (uniquePhotoIds), so the count matches only when every one is mine.
 */
export const PHOTOS_OK = "(SELECT count(*) FROM media WHERE owner_id = ? AND kind = 'IMAGE' AND id IN (SELECT value FROM json_each(?))) = ?";
export const photoValues = (me: string, ids: string[]) => [me, JSON.stringify(ids), ids.length] as const;

/**
 * The two statements that replace a post's photos in post_media. Put them before the post's own write in the same
 * saveOnce batch: that write (with PHOTOS_OK, author and revision) is last, so a failed save undoes these too.
 * One JSON value through json_each, so any number of photos binds 3 values (D1 allows 100 per query).
 */
export function replacePhotoWrites(postId: string, ids: string[]): D1PreparedStatement[] {
  return [
    env.DB.prepare("DELETE FROM post_media WHERE post_id = ?").bind(postId),
    env.DB.prepare("INSERT INTO post_media (post_id, media_id) SELECT ?, value FROM json_each(?)").bind(postId, JSON.stringify(ids)),
  ];
}

/** Whether all these photos are mine; used after a failed save to tell 400 (photo) from the other reasons. */
export async function allPhotosMine(me: string, ids: string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const row = await env.DB.prepare(`SELECT ${PHOTOS_OK} AS ok`).bind(...photoValues(me, ids)).first<{ ok: number }>();
  return row?.ok === 1;
}

export const mediaRouter = Router();

/**
 * 사진 보기 (3-1 미리보기, 글 보기). Who may see it is photoAccess (#136): photos used outside posts, photos in a public
 * post and photos not in any post yet are everyone's; a photo only in private, draft or trashed posts is the author's,
 * and anyone else gets 404. A photo never changes (an edit is a new id): everyone's photos are cached for a year,
 * the author-only ones are private, no-store so no shared cache keeps them.
 */
mediaRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  if (!MEDIA_ID.test(id)) throw mediaNotFound();
  // TODO(#137): optionalUser(res) once it reaches feat/backend-media (세웅님 #131). Same check until then.
  const userId: unknown = res.locals.userId;
  const viewer = typeof userId === "string" && userId !== "" ? userId : null;
  const row = await env.DB.prepare(
    `SELECT m.storage_key, m.mime, m.owner_id, ${USED_OUTSIDE_POSTS} AS outside,
        EXISTS (SELECT 1 FROM post_media pm WHERE pm.media_id = m.id) AS bound,
        EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id = pm.post_id
                 WHERE pm.media_id = m.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.visibility = 'public') AS public_post
       FROM media m WHERE m.id = ? AND m.kind = 'IMAGE'`,
  )
    .bind(id)
    .first<PhotoUse & { storage_key: string; mime: string }>();
  if (!row) throw mediaNotFound();
  const access = photoAccess(row, viewer);
  if (access === "hidden") throw mediaNotFound();
  const object = await env.MEDIA.get(row.storage_key);
  if (!object) throw mediaNotFound();
  res.set({
    "Content-Type": row.mime,
    "Cache-Control": access === "everyone" ? "public, max-age=31536000, immutable" : "private, no-store",
    "X-Content-Type-Options": "nosniff",
    ETag: object.httpEtag,
  });
  res.send(Buffer.from(await object.arrayBuffer()));
});
