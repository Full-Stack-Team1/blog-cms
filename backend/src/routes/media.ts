// 사진 보기 (button_action.md 3-1, #125) and 글에 사진 묶기 (#136). mediaRouter is mounted at /api/media.
// 사진 올리기 POST /api/media/images does not come through Express: index.ts sends it to media-upload.ts, which reads
// the Workers Request natively (Express spent 150–440ms CPU on a 10MB body; 팀장님 2026-12-07).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { optionalUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { neighborReadableSql, neighborReadableValues, postMediaIds, protectedShownSql } from "./posts-schema";
import { contentDisposition, downloadAccess, type FileUse } from "./media-file";
import { MEDIA_ID, photoAccess, type PhotoUse } from "./media-image";
import { smallPhoto } from "./media-small";
import { USED_BY_PROFILE } from "./blog-profile-schema";

const mediaNotFound = () => new ApiError(404, "NOT_FOUND", "사진을 찾을 수 없습니다.");
const fileNotFound = () => new ApiError(404, "NOT_FOUND", "파일을 찾을 수 없습니다.");

/**
 * "This photo is used outside posts" as an SQL expression on media m: one of the four photo boxes of a blog profile
 * (프로필 사진·커버·아이콘·파비콘, #376, 0017 — one EXISTS per column so each uses its index), or the site's share image
 * (운영자 사이트 정보, site_settings.share_image_id), which search engines and messengers must be able to fetch.
 * Such a photo is everyone's.
 * The clean-up job (media-cleanup.ts, #201) uses this same expression: a new feature that keeps photos outside posts
 * MUST add its table here in the same PR, or the job deletes those photos after 7 days.
 */
export const USED_OUTSIDE_POSTS = `(${USED_BY_PROFILE} OR EXISTS (SELECT 1 FROM site_settings s WHERE s.share_image_id = m.id))`;

/** The photo:<id> and file:<id> of a body, each once (bodyMedia in posts-schema.ts). */
export interface BodyMedia {
  photos: string[];
  files: string[];
}

/** "Every one of these ids is a media row of mine of this kind": the ids are distinct, so the count matches only then. */
const ALL_MINE = (kind: "IMAGE" | "FILE") =>
  `(SELECT count(*) FROM media WHERE owner_id = ? AND kind = '${kind}' AND id IN (SELECT value FROM json_each(?))) = ?`;

/**
 * The body's photos must all be images I uploaded and its files files I uploaded (#136, #149). Part of the last write
 * of saving a draft, publishing and editing, like CATEGORY_OK, so one that is not mine (or not there) leaves 0 rows
 * and undoes the whole batch (400). Values: mediaValues(me, media).
 */
export const MEDIA_OK = `${ALL_MINE("IMAGE")} AND ${ALL_MINE("FILE")}`;
export const mediaValues = (me: string, { photos, files }: BodyMedia) =>
  [me, JSON.stringify(photos), photos.length, me, JSON.stringify(files), files.length] as const;

/**
 * The two statements that replace a post's photos and files in post_media. Put them before the post's own write in
 * the same saveOnce batch: that write (with MEDIA_OK, author and revision) is last, so a failed save undoes these too.
 * One JSON value through json_each, so any number of ids binds 2 values (D1 allows 100 per query).
 */
export function replaceMediaWrites(postId: string, { photos, files }: BodyMedia): D1PreparedStatement[] {
  return [
    env.DB.prepare("DELETE FROM post_media WHERE post_id = ?").bind(postId),
    env.DB.prepare("INSERT INTO post_media (post_id, media_id) SELECT ?, value FROM json_each(?)")
      .bind(postId, JSON.stringify(postMediaIds({ photos, files }))),
  ];
}

/** After a failed save: which kind is not all mine (400 photo or file), or null when both are fine. */
export async function mediaNotMine(me: string, { photos, files }: BodyMedia): Promise<"photo" | "file" | null> {
  const [photoOk, fileOk] = await env.DB.batch([
    env.DB.prepare(`SELECT ${ALL_MINE("IMAGE")} AS ok`).bind(me, JSON.stringify(photos), photos.length),
    env.DB.prepare(`SELECT ${ALL_MINE("FILE")} AS ok`).bind(me, JSON.stringify(files), files.length),
  ]);
  if ((photoOk?.results?.[0] as { ok: number } | undefined)?.ok !== 1) return "photo";
  if ((fileOk?.results?.[0] as { ok: number } | undefined)?.ok !== 1) return "file";
  return null;
}

export const mediaRouter = Router();

/**
 * 사진 보기 (3-1 미리보기, 글 보기). Who may see it is photoAccess (#136): photos used outside posts, photos in a public
 * post and photos not in any post yet are everyone's; a photo in a neighbour post is also its readers' (#245), in a 보호 post anyone's
 * who has its id — only the unlocked body shows it (#254); a photo
 * only in private, draft or trashed posts is the author's,
 * and anyone else gets 404. A photo never changes (an edit is a new id): everyone's photos are cached for a year,
 * the author's and readers' ones are private, no-store so no shared cache keeps them.
 * ?size=small gives the copy for phones (media-small.ts, #629) to exactly the same people; any other size is 400.
 */
mediaRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  if (!MEDIA_ID.test(id)) throw mediaNotFound();
  const { size } = req.query;
  if (size !== undefined && size !== "small") throw new ApiError(400, "VALIDATION_FAILED", "사진 크기는 small만 고를 수 있습니다.");
  const viewer = optionalUser(res);
  const row = await env.DB.prepare(
    `SELECT m.storage_key, m.mime, m.owner_id, ${USED_OUTSIDE_POSTS} AS outside,
        EXISTS (SELECT 1 FROM post_media pm WHERE pm.media_id = m.id) AS bound,
        EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id = pm.post_id
                 WHERE pm.media_id = m.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.visibility = 'public') AS public_post,
        EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id = pm.post_id
                 WHERE pm.media_id = m.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND (${neighborReadableSql("p")} OR ${protectedShownSql("p")})) AS reader_post
       FROM media m WHERE m.id = ? AND m.kind = 'IMAGE'`,
  )
    .bind(...neighborReadableValues(viewer), id)
    .first<PhotoUse & { storage_key: string; mime: string }>();
  if (!row) throw mediaNotFound();
  const access = photoAccess(row, viewer);
  if (access === "hidden") throw mediaNotFound();
  if (size === "small") {
    const small = await smallPhoto(env.MEDIA, env.IMAGES, row.storage_key, row.mime);
    if (!small) throw mediaNotFound();
    res.set({
      "Content-Type": small.mime,
      // An original sent in place of a copy is kept for an hour only, so the copy is used once it can be made.
      "Cache-Control": access !== "everyone" ? "private, no-store" : small.final ? "public, max-age=31536000, immutable" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      ETag: small.etag,
    });
    res.send(Buffer.from(small.bytes));
    return;
  }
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

/**
 * 파일 내려받기 (3-5, #149). Who may download is downloadAccess: a file in a public post is everyone's, a file only in
 * private, draft or trashed posts or in no post yet is the author's, and anyone else gets 404. Always an attachment of
 * application/octet-stream with nosniff, so the browser saves it and never opens or runs it.
 */
mediaRouter.get("/:id/download", async (req, res) => {
  const id = req.params.id;
  if (!MEDIA_ID.test(id)) throw fileNotFound();
  const viewer = optionalUser(res);
  const row = await env.DB.prepare(
    `SELECT m.storage_key, m.file_name, m.owner_id,
        EXISTS (SELECT 1 FROM post_media pm WHERE pm.media_id = m.id) AS bound,
        EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id = pm.post_id
                 WHERE pm.media_id = m.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.visibility = 'public') AS public_post,
        EXISTS (SELECT 1 FROM post_media pm JOIN posts p ON p.id = pm.post_id
                 WHERE pm.media_id = m.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND (${neighborReadableSql("p")} OR ${protectedShownSql("p")})) AS reader_post
       FROM media m WHERE m.id = ? AND m.kind = 'FILE'`,
  )
    .bind(...neighborReadableValues(viewer), id)
    .first<FileUse & { storage_key: string; file_name: string }>();
  if (!row) throw fileNotFound();
  const access = downloadAccess(row, viewer);
  if (access === "hidden") throw fileNotFound();
  const object = await env.MEDIA.get(row.storage_key);
  if (!object) throw fileNotFound();
  res.set({
    "Content-Type": "application/octet-stream",
    "Content-Disposition": contentDisposition(row.file_name),
    "Cache-Control": access === "everyone" ? "public, max-age=31536000, immutable" : "private, no-store",
    "X-Content-Type-Options": "nosniff",
    ETag: object.httpEtag,
  });
  res.send(Buffer.from(await object.arrayBuffer()));
});
