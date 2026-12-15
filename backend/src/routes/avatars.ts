// 여러 회원의 프로필 사진 (api/avatars.ts, 팀장 2026-12-15). 글 목록 · 이웃 · 댓글 · 이달의 블로그 응답에는 사진이 없어서
// 화면이 처음 보는 회원들을 모아 한 번에 묻는다.
import { env } from "cloudflare:workers";
import { Router } from "express";
import { ok } from "../http/response";
import { parseAvatarIds, toAvatars, type AvatarRow } from "./avatars-schema";

export const avatarsRouter = Router();

avatarsRouter.get("/", async (req, res) => {
  const ids = parseAvatarIds(req.query.ids);
  // id들은 JSON 값 하나로 보낸다(D1은 한 문장에 값 100개까지).
  const { results } = await env.DB.prepare(
    "SELECT user_id, avatar_media_id AS image FROM blog_profiles WHERE user_id IN (SELECT value FROM json_each(?)) AND avatar_media_id IS NOT NULL",
  )
    .bind(JSON.stringify(ids))
    .all<AvatarRow>();
  ok(res, toAvatars(ids, results));
});
