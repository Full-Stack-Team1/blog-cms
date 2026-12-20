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
import { idempotent } from "../http/idempotency";
import { WITHDRAW_OPTIONAL_TABLES, WithdrawBody, withdrawStatements } from "./account-delete-schema";
import { OPTIONAL_TABLES, chunks, resetStatements } from "./blog-reset-schema";
import { withSmallKeys } from "./media-small";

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

/**
 * 회원 탈퇴 (유저 시나리오 C19, 약관 제10조). 확인 문구를 받고, 블로그 초기화와 같은 방법으로 내 글·사진·카테고리·설정을 지운 뒤
 * 다른 영역에 남은 내 흔적과 users 행을 한 batch로 지운다(전부 되거나 하나도 안 됨). 사진 파일(R2)은 행을 지운 뒤 지우고,
 * 실패하면 기록만 남긴다. 운영자 계정은 사이트를 맡는 사람이 없어지지 않게 탈퇴할 수 없다. 끝나면 로그인 쿠키를 지운다.
 */
meRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  parseInput(WithdrawBody, req.body);
  const user = await env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(me).first<{ role: string }>();
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  if (user.role === "admin") throw new ApiError(403, "FORBIDDEN", "운영자 계정은 탈퇴할 수 없어요. 다른 운영자에게 권한을 넘긴 뒤 다시 해 주세요.");
  const names = [...new Set([...OPTIONAL_TABLES, ...WITHDRAW_OPTIONAL_TABLES])];
  const [tables, keys] = await env.DB.batch([
    env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${names.map(() => "?").join(", ")})`).bind(...names),
    env.DB.prepare("SELECT storage_key FROM media WHERE owner_id = ?").bind(me),
  ]);
  const present = new Set((tables.results as { name: string }[]).map((t) => t.name));
  await env.DB.batch([...resetStatements(present), ...withdrawStatements(present)].map((sql) => env.DB.prepare(sql).bind(me)));
  for (const part of chunks(withSmallKeys((keys.results as { storage_key: string }[]).map((k) => k.storage_key)))) {
    try {
      await env.MEDIA.delete(part);
    } catch (error) {
      console.error("withdraw: R2 delete failed", { user: me, files: part.length, error: String(error) });
    }
  }
  res.append("Set-Cookie", clearedSessionCookie());
  ok(res, null);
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
