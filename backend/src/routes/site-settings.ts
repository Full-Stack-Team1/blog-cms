// 사이트 정보 (api/site-settings.ts). siteSettingsRouter → /api/site-settings(누구나 읽기),
// adminSiteSettingsRouter → /api/admin/site-settings(role=admin 읽기·저장).
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { SiteSettingsBody, toSiteSettings, type SiteSettingsRow } from "./site-settings-schema";

const SELECT =
  "SELECT service_intro, operator_name, contact_email, privacy_officer, privacy_email, site_description, share_image_id, updated_at FROM site_settings WHERE id = 1";
export const loadSiteSettings = async () => toSiteSettings(await env.DB.prepare(SELECT).first<SiteSettingsRow>());
const load = loadSiteSettings;

export const siteSettingsRouter = Router();

siteSettingsRouter.get("/", async (_req, res) => {
  ok(res, await load());
});

export const adminSiteSettingsRouter = Router();

adminSiteSettingsRouter.get("/", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, await load());
});

adminSiteSettingsRouter.put("/", idempotent, async (req, res) => {
  const admin = await requireAdmin(res, env.DB);
  const b = parseInput(SiteSettingsBody, req.body ?? {});
  // 공유 이미지는 올린 사진(media, kind IMAGE)이어야 한다. 아니면 og:image가 빈 주소가 된다.
  if (b.shareImageId) {
    const photo = await env.DB.prepare("SELECT 1 FROM media WHERE id = ? AND kind = 'IMAGE'").bind(b.shareImageId).first();
    if (!photo) throw new ApiError(400, "VALIDATION_FAILED", "공유 이미지를 찾을 수 없어요. 다시 올려 주세요.", { fields: [{ path: "shareImageId", message: "공유 이미지를 다시 올려 주세요." }] });
  }
  await env.DB.prepare(
    `INSERT INTO site_settings (id, service_intro, operator_name, contact_email, privacy_officer, privacy_email, site_description, share_image_id, updated_by)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET service_intro = excluded.service_intro, operator_name = excluded.operator_name,
       contact_email = excluded.contact_email, privacy_officer = excluded.privacy_officer, privacy_email = excluded.privacy_email,
       site_description = excluded.site_description, share_image_id = excluded.share_image_id,
       updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
  )
    .bind(b.serviceIntro, b.operatorName, b.contactEmail, b.privacyOfficer, b.privacyEmail, b.siteDescription, b.shareImageId, admin)
    .run();
  ok(res, await load());
});
