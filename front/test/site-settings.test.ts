// @vitest-environment jsdom
// 사이트 정보 → 개인정보 처리방침 머리말·9조, 로컬 로그인 모드 저장 (utils/site-settings.ts, screens/legal/content.ts).
import { beforeEach, describe, expect, it } from "vitest";
import { PRIVACY_CONTACT_HEADING, PRIVACY_EMAIL_PENDING, privacyDoc } from "@/screens/legal/content";
import { SITE_DEFAULTS, loadSiteSettings, saveSiteSettings } from "@/utils/site-settings";

const contact = (doc: ReturnType<typeof privacyDoc>) => doc.sections.find((s) => s.heading === PRIVACY_CONTACT_HEADING)?.items;

describe("privacyDoc", () => {
  it("기본값은 지금 문구와 같다", () => {
    const doc = privacyDoc(SITE_DEFAULTS);
    expect(doc.intro.startsWith("레지스트로 운영팀은 ")).toBe(true);
    expect(contact(doc)).toEqual(["개인정보 보호책임자: 레지스트로 운영팀 팀장", PRIVACY_EMAIL_PENDING]);
  });
  it("운영자가 정한 값으로 채우고 받침에 맞춰 은/는을 고른다", () => {
    const doc = privacyDoc({ operatorName: "블로그", privacyOfficer: "홍길동", privacyEmail: "privacy@example.com" });
    expect(doc.intro.startsWith("블로그는 ")).toBe(true);
    expect(contact(doc)).toEqual(["개인정보 보호책임자: 홍길동", "문의처: privacy@example.com"]);
  });
});

describe("로컬 로그인 모드 저장", () => {
  beforeEach(() => localStorage.clear());
  it("저장한 값을 다시 읽는다", async () => {
    expect(await loadSiteSettings()).toEqual(SITE_DEFAULTS);
    const r = await saveSiteSettings({ ...SITE_DEFAULTS, operatorName: "팀1" });
    expect(r.ok).toBe(true);
    const s = await loadSiteSettings();
    expect(s.operatorName).toBe("팀1");
    expect(s.updatedAt).not.toBeNull();
  });
});
