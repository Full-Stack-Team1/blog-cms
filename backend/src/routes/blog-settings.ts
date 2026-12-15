// 블로그 꾸미기·설정 API, mounted at /api/blog (button_action.md 8-13, 8-15).
// One row per user in blog_settings: the whole settings document as JSON plus a revision for If-Match.
// Every save needs Idempotency-Key and If-Match (8-13 "저장 요청은 Idempotency-Key와 If-Match(revision)를 지킨다").
import { Router, type Request, type Response } from "express";
import { env } from "cloudflare:workers";
import type { BlogSettings } from "@api/blog-settings";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  FeedHiddenBody, LinksBody, MenuBody, PluginBody, SettingsPatch, SidebarModulesBody, applyPatch, isPluginId, withDefaults, type SavedSettings,
} from "./blog-settings-schema";

export const blogSettingsRouter = Router();

/** A user who never saved has the starting values at revision 1 (no row yet). */
const FIRST_REVISION = 1;

async function load(userId: string): Promise<{ settings: BlogSettings; revision: number; saved: boolean }> {
  const row = await env.DB.prepare("SELECT settings, revision FROM blog_settings WHERE user_id = ?")
    .bind(userId)
    .first<{ settings: string; revision: number }>();
  if (!row) return { settings: withDefaults(null), revision: FIRST_REVISION, saved: false };
  return { settings: withDefaults(JSON.parse(row.settings) as SavedSettings), revision: row.revision, saved: true };
}

/**
 * Read → change → save guarded by the revision. The first save inserts the row (a second first-save at the same
 * moment inserts nothing); later saves update it only while the revision still matches. Either way a stale screen
 * changes no row, so it gets 409 instead of overwriting.
 */
async function save(req: Request, res: Response, change: (settings: BlogSettings) => BlogSettings) {
  const userId = requireUser(res);
  const expected = parseIfMatch(req.get("If-Match"));
  const current = await load(userId);
  if (current.revision !== expected) throw revisionConflict(current.revision);

  const next = change(current.settings);
  const json = JSON.stringify(next);
  const write = current.saved
    ? env.DB.prepare(
        "UPDATE blog_settings SET settings = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND revision = ?",
      ).bind(json, userId, expected)
    : env.DB.prepare("INSERT INTO blog_settings (user_id, settings, revision) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING").bind(
        userId,
        json,
        expected + 1,
      );

  if (await saveOnce(res, [write], next, { revision: expected + 1 })) return;
  // Someone saved between our read and write.
  throw revisionConflict((await load(userId)).revision);
}

blogSettingsRouter.get("/settings", async (_req, res) => {
  const { settings, revision } = await load(requireUser(res));
  ok(res, settings, { revision });
});

blogSettingsRouter.patch("/settings", idempotent, async (req, res) => {
  const patch = parseInput(SettingsPatch, req.body);
  await save(req, res, (s) => applyPatch(s, patch));
});

blogSettingsRouter.put("/sidebar", idempotent, async (req, res) => {
  const { modules } = parseInput(SidebarModulesBody, req.body);
  await save(req, res, (s) => ({ ...s, sidebarModules: modules }));
});

blogSettingsRouter.put("/menu", idempotent, async (req, res) => {
  const { items } = parseInput(MenuBody, req.body);
  await save(req, res, (s) => ({ ...s, menu: items }));
});

blogSettingsRouter.put("/links", idempotent, async (req, res) => {
  const { items } = parseInput(LinksBody, req.body);
  await save(req, res, (s) => ({ ...s, links: items }));
});

/** 피드 숨기기 (유저 시나리오 C8): "이 추천 더 보지 않기"·"이 블로그 추천받지 않기"를 계정에 저장해 새로고침·다른 기기에서도 빠지게. */
blogSettingsRouter.put("/feed-hidden", idempotent, async (req, res) => {
  const { posts, blogs } = parseInput(FeedHiddenBody, req.body);
  await save(req, res, (s) => ({ ...s, feedHidden: { posts: [...new Set(posts)], blogs: [...new Set(blogs)] } }));
});

blogSettingsRouter.put("/plugins/:id", idempotent, async (req, res) => {
  const id = String(req.params.id);
  if (!isPluginId(id)) throw new ApiError(404, "NOT_FOUND", "없는 플러그인입니다.");
  const { on } = parseInput(PluginBody, req.body);
  await save(req, res, (s) => ({ ...s, plugins: { ...s.plugins, [id]: { on } } }));
});
