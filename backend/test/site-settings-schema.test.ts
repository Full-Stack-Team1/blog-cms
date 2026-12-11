// 사이트 정보 입력 검사 · 기본값 (api/site-settings.ts).
import { describe, expect, it } from "vitest";
import { SITE_DEFAULTS, SiteSettingsBody, toSiteSettings } from "../src/routes/site-settings-schema";

const good = { serviceIntro: " 블로그 소개 ", operatorName: "blog 운영팀", contactEmail: "Help@Example.com ", privacyOfficer: "팀장", privacyEmail: "", siteDescription: "블로그 설명", shareImageId: null };

describe("SiteSettingsBody", () => {
  it("trims, lower-cases emails and allows an empty email", () => {
    expect(SiteSettingsBody.parse(good)).toEqual({ ...good, serviceIntro: "블로그 소개", contactEmail: "help@example.com" });
  });
  it("refuses empty text, too long text, a bad email and unknown fields", () => {
    expect(SiteSettingsBody.safeParse({ ...good, operatorName: "  " }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, serviceIntro: "가".repeat(201) }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, privacyEmail: "not-mail" }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, bankAccount: "1" }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, siteDescription: "가".repeat(151) }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, shareImageId: "../etc" }).success).toBe(false);
    expect(SiteSettingsBody.safeParse({ ...good, shareImageId: undefined }).success).toBe(false);
  });
  it("takes an uploaded photo id as the share image", () => {
    const id = "3f9a2c1b-0000-4000-8000-000000000000";
    expect(SiteSettingsBody.parse({ ...good, shareImageId: id }).shareImageId).toBe(id);
  });
});

describe("toSiteSettings", () => {
  it("answers the defaults when nothing was saved", () => {
    expect(toSiteSettings(null)).toEqual(SITE_DEFAULTS);
    expect(SITE_DEFAULTS.updatedAt).toBeNull();
  });
  it("maps a saved row", () => {
    const s = toSiteSettings({ service_intro: "a", operator_name: "b", contact_email: "c@d.e", privacy_officer: "f", privacy_email: "", site_description: "설명", share_image_id: null, updated_at: "2026-12-10T00:00:00.000Z" });
    expect(s).toEqual({ serviceIntro: "a", operatorName: "b", contactEmail: "c@d.e", privacyOfficer: "f", privacyEmail: "", siteDescription: "설명", shareImageId: null, updatedAt: "2026-12-10T00:00:00.000Z" });
  });
});
