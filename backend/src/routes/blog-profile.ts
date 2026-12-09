// 블로그 프로필 API (명세 (2)-필수1 "프로필 수정", #108, button_action.md 8-5·8-6·8-15).
// blogProfileRouter is mounted at /api/blogs/:userId (anyone's profile) and myBlogProfileRouter at /api/blog (mine).
// Each answers only "/" itself, so the posts·tags·categories routers under /api/blogs/:userId and the blog settings
// router under /api/blog (/settings, /sidebar …) are left alone.
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { clearedSessionCookie } from "./auth-jwt";
import {
  BlogProfilePatch, FIRST_REVISION, applyPatch, blogNotFound, toBlogProfile, toMyBlogProfile, type ProfileRow,
} from "./blog-profile-schema";
import { parseBlogUserId } from "./tags-schema";

const PROFILE = `SELECT u.id, u.nickname, p.title, p.intro, p.revision
  FROM users u LEFT JOIN blog_profiles p ON p.user_id = u.id
 WHERE u.id = ?`;

const loadProfile = (userId: string) => env.DB.prepare(PROFILE).bind(userId).first<ProfileRow>();

/** My row, or the same 401 GET /api/me gives (cookie cleared) when a valid JWT's account is gone. */
async function loadMine(res: Response, userId: string): Promise<ProfileRow> {
  const row = await loadProfile(userId);
  if (row) return row;
  res.append("Set-Cookie", clearedSessionCookie());
  throw new ApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
}

export const blogProfileRouter = Router({ mergeParams: true });

/** 블로그 주인 영역 (8-5): anyone's blog name·별명·소개. No sign-in needed. */
blogProfileRouter.get("/", async (req, res) => {
  const userId = parseBlogUserId(String((req.params as { userId?: string }).userId));
  const row = await loadProfile(userId);
  if (!row) throw blogNotFound();
  ok(res, toBlogProfile(row));
});

export const myBlogProfileRouter = Router();

/** 블로그 설정·홈편집 화면 (8-6·8-15): my profile and the revision to send back as If-Match. */
myBlogProfileRouter.get("/", async (_req, res) => {
  const row = await loadMine(res, requireUser(res));
  ok(res, toMyBlogProfile(row), { revision: row.revision ?? FIRST_REVISION });
});

/**
 * [적용] (8-6): only the boxes sent change. The nickname goes to users and the rest to blog_profiles in one batch;
 * the blog_profiles write is last and guarded by the revision, so a stale screen (409) changes neither.
 * The first save inserts the row (a second first-save at the same moment inserts nothing and gets 409).
 */
myBlogProfileRouter.patch("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const expected = parseIfMatch(req.get("If-Match"));
  const patch = parseInput(BlogProfilePatch, req.body);
  const current = await loadMine(res, me);
  const currentRevision = current.revision ?? FIRST_REVISION;
  if (currentRevision !== expected) throw revisionConflict(currentRevision);

  const next = applyPatch(current, patch);
  const writes: D1PreparedStatement[] = [];
  if (patch.nickname !== undefined) {
    writes.push(
      env.DB.prepare("UPDATE users SET nickname = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").bind(next.nickname, me),
    );
  }
  writes.push(
    current.revision === null
      ? env.DB.prepare(
          `INSERT INTO blog_profiles (user_id, title, intro, revision)
           SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)
           ON CONFLICT(user_id) DO NOTHING`,
        ).bind(me, next.title, next.intro ?? "", expected + 1, me)
      : env.DB.prepare(
          `UPDATE blog_profiles SET title = ?, intro = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE user_id = ? AND revision = ?`,
        ).bind(next.title, next.intro ?? "", me, expected),
  );

  if (await saveOnce(res, writes, toMyBlogProfile(next), { revision: expected + 1 })) return;
  // Someone saved between our read and write (or the account was deleted meanwhile).
  const latest = await loadMine(res, me);
  throw revisionConflict(latest.revision ?? FIRST_REVISION);
});
