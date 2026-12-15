// 사이트 정보 (api/site-settings.ts): 푸터·개인정보 처리방침이 읽고, 운영자 [사이트 정보] 화면이 고친다.
// 서버 모드는 GET /api/site-settings · PUT /api/admin/site-settings. 로컬 로그인 모드(vite dev, 서버 없음)는 이 브라우저의
// localStorage에 저장해 화면을 그대로 써 볼 수 있게 한다.
import { useEffect, useState } from "react";
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";

/** api/site-settings.ts SiteSettings와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type SiteSettings = {
  serviceIntro: string;
  operatorName: string;
  contactEmail: string;
  privacyOfficer: string;
  privacyEmail: string;
  /** 검색 결과·공유 미리보기의 사이트 설명(첫 화면). 150자까지. */
  siteDescription: string;
  /** 기본 공유 이미지(올린 사진 id). 대표 사진 없는 글과 첫 화면 미리보기에 나온다. */
  shareImageId: string | null;
  updatedAt: string | null;
};
export type SiteSettingsBody = Omit<SiteSettings, "updatedAt">;

/** 서버 routes/site-settings-schema.ts SITE_DEFAULTS와 같다. */
export const SITE_DEFAULTS: SiteSettings = {
  serviceIntro: "레지스트로는 글을 쓰고 이웃과 나누는 블로그 서비스입니다.",
  operatorName: "레지스트로 운영팀",
  contactEmail: "",
  privacyOfficer: "레지스트로 운영팀 팀장",
  privacyEmail: "",
  siteDescription: "레지스트로는 글로 기록하고 이웃과 나누는 블로그입니다.",
  shareImageId: null,
  updatedAt: null,
};

export const LOCAL_SITE_SETTINGS_KEY = "blog.siteSettings";

function readLocal(): SiteSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_SITE_SETTINGS_KEY) ?? "null");
    return saved ? { ...SITE_DEFAULTS, ...saved } : SITE_DEFAULTS;
  } catch {
    return SITE_DEFAULTS;
  }
}

/** 못 읽으면 기본값(푸터·처리방침이 비지 않게). */
export async function loadSiteSettings(): Promise<SiteSettings> {
  if (usesLocalAuth()) return readLocal();
  const r = await api<SiteSettings>("GET", "/api/site-settings");
  return r.ok && r.data ? r.data : SITE_DEFAULTS;
}

export type SaveResult = { ok: true; data: SiteSettings } | { ok: false; error: string; fields: { path: string; message: string }[] };

export async function saveSiteSettings(body: SiteSettingsBody): Promise<SaveResult> {
  if (usesLocalAuth()) {
    const data = { ...body, updatedAt: new Date().toISOString() };
    localStorage.setItem(LOCAL_SITE_SETTINGS_KEY, JSON.stringify(data));
    return { ok: true, data };
  }
  const r = await api<SiteSettings>("PUT", "/api/admin/site-settings", body);
  if (r.ok && r.data) return { ok: true, data: r.data };
  return { ok: false, error: r.error ?? "저장하지 못했어요. 잠시 후 다시 해 주세요.", fields: r.fields };
}

/** 처음에는 기본값을 보여 주고, 읽어 오면 바꾼다. */
export function useSiteSettings(): SiteSettings {
  const [s, setS] = useState<SiteSettings>(SITE_DEFAULTS);
  useEffect(() => {
    let on = true;
    void loadSiteSettings().then((v) => on && setS(v));
    return () => {
      on = false;
    };
  }, []);
  return s;
}
