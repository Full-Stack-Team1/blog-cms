// 사진 보기 (button_action.md 3-1, #125). mediaRouter is mounted at /api/media.
// 사진 올리기 POST /api/media/images does not come through Express: index.ts sends it to media-upload.ts, which reads
// the Workers Request natively (Express spent 150–440ms CPU on a 10MB body; 팀장님 2026-12-07).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { ApiError } from "../http/errors";
import { MEDIA_ID } from "./media-image";

const mediaNotFound = () => new ApiError(404, "NOT_FOUND", "사진을 찾을 수 없습니다.");

export const mediaRouter = Router();

/**
 * 사진 보기 (3-1 미리보기, 글 보기). No sign-in: the id is a random UUID. Matching a post's visibility comes with
 * binding photos to posts (later issue). A photo never changes (an edit is a new id), so browsers keep it for a year.
 */
mediaRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  if (!MEDIA_ID.test(id)) throw mediaNotFound();
  const row = await env.DB.prepare("SELECT storage_key, mime FROM media WHERE id = ? AND kind = 'IMAGE'")
    .bind(id)
    .first<{ storage_key: string; mime: string }>();
  if (!row) throw mediaNotFound();
  const object = await env.MEDIA.get(row.storage_key);
  if (!object) throw mediaNotFound();
  res.set({
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    ETag: object.httpEtag,
  });
  res.send(Buffer.from(await object.arrayBuffer()));
});
