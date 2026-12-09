// 내 정보·테마 저장·로그아웃 (명세 (2)-필수1, #105, button_action.md 0절 "로그인"·5절 "테마"·9절).
// meRouter is mounted at /api/me and sessionRouter at /api/session (two routers in one file, like routes/tags.ts).
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { Me } from "@api/users";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { clearedSessionCookie } from "./auth-jwt";
import { ME_COLUMNS, PatchMeBody, meFromRow, type MeRow } from "./auth-schema";

/**
 * The answer for a users row. The role comes from the table, not the JWT, because the JWT keeps the role it was
 * signed with for up to 7 days (#78 review). A valid JWT whose row is gone (deleted account) is signed out:
 * the cookie is cleared and the answer is the same 401 as having no cookie.
 */
function answerMe(res: Response, row: MeRow | null): Me {
  const me = meFromRow(row);
  if (me) return me;
  res.append("Set-Cookie", clearedSessionCookie());
  // The same answer requireUser gives without a cookie, so the screen handles both the same way.
  throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
}

export const meRouter = Router();

meRouter.get("/", async (_req, res) => {
  const userId = requireUser(res);
  const row = await env.DB.prepare(`SELECT ${ME_COLUMNS} FROM users WHERE id = ?`).bind(userId).first<MeRow>();
  ok(res, answerMe(res, row));
});

/**
 * No Idempotency-Key or If-Match: saving the same theme twice ends the same, and for the 해·달 button the last click
 * should win (#105). RETURNING answers with the row as saved, so the screen gets what the next GET will show.
 */
meRouter.patch("/", async (req, res) => {
  const userId = requireUser(res);
  const { theme } = parseInput(PatchMeBody, req.body);
  const row = await env.DB.prepare(
    `UPDATE users SET theme = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? RETURNING ${ME_COLUMNS}`,
  )
    .bind(theme, userId)
    .first<MeRow>();
  ok(res, answerMe(res, row));
});

export const sessionRouter = Router();

/**
 * 로그아웃. Always 200 and always clears the cookie, signed in or not, so a broken cookie can be removed any time.
 * Other sites cannot sign someone out: the same-origin check answers 403 and SameSite=Lax keeps the cookie off their requests.
 */
sessionRouter.delete("/", (_req, res) => {
  res.append("Set-Cookie", clearedSessionCookie());
  ok(res, null);
});
