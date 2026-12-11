// 사이트 정보 (api/site-settings.ts): 기본값 · 입력 검사 · DB 줄 → 응답. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { SiteSettings } from "@api/site-settings";
import { MEDIA_ID } from "./media-image";

/** 한 번도 저장하지 않았을 때(표에 줄이 없을 때) 쓰는 값. front/src/screens/legal의 지금 문구와 같다. */
export const SITE_DEFAULTS: SiteSettings = {
  serviceIntro: "blog는 글을 쓰고 이웃과 나누는 블로그 서비스입니다.",
  operatorName: "blog 운영팀",
  contactEmail: "",
  privacyOfficer: "blog 운영팀 팀장",
  privacyEmail: "",
  siteDescription: "Full Stack Team1 블로그 및 콘텐츠 관리 시스템",
  shareImageId: null,
  updatedAt: null,
};

const text = (label: string, max: number) =>
  z
    .string({ error: `${label}을(를) 적어 주세요.` })
    .trim()
    .min(1, `${label}을(를) 적어 주세요.`)
    .max(max, `${label}은(는) ${max}자까지 쓸 수 있어요.`);
const email = (label: string) =>
  z
    .string({ error: `${label}이 올바르지 않아요.` })
    .trim()
    .toLowerCase()
    .max(254, `${label}이 너무 길어요.`)
    .refine((v) => v === "" || z.email().safeParse(v).success, `${label} 형식을 확인해 주세요.`);

export const SiteSettingsBody = z.strictObject({
  serviceIntro: text("서비스 소개", 200),
  operatorName: text("운영 주체", 50),
  contactEmail: email("문의 이메일"),
  privacyOfficer: text("개인정보 보호책임자", 50),
  privacyEmail: email("개인정보 문의 이메일"),
  siteDescription: text("사이트 설명", 150),
  shareImageId: z.union([z.null(), z.string().regex(MEDIA_ID, "공유 이미지를 다시 올려 주세요.")], { error: "공유 이미지를 다시 올려 주세요." }),
});

export type SiteSettingsRow = {
  service_intro: string;
  operator_name: string;
  contact_email: string;
  privacy_officer: string;
  privacy_email: string;
  site_description: string;
  share_image_id: string | null;
  updated_at: string;
};

export function toSiteSettings(row: SiteSettingsRow | null): SiteSettings {
  if (!row) return SITE_DEFAULTS;
  return {
    serviceIntro: row.service_intro,
    operatorName: row.operator_name,
    contactEmail: row.contact_email,
    privacyOfficer: row.privacy_officer,
    privacyEmail: row.privacy_email,
    siteDescription: row.site_description,
    shareImageId: row.share_image_id,
    updatedAt: row.updated_at,
  };
}
