// 사이트 정보 (docs/operator-design.md 운영자 > 사이트 정보). Types only.
// GET /api/site-settings → SiteSettings (누구나: 로그인 화면·약관 아래 푸터와 개인정보 처리방침 9조가 읽는다).
// PUT /api/admin/site-settings (role=admin) body SiteSettingsBody → SiteSettings.

export interface SiteSettings {
  /** 푸터 첫 줄의 서비스 소개. 1~200자. */
  serviceIntro: string;
  /** 운영 주체(푸터 © 뒤, 처리방침 머리말). 1~50자. */
  operatorName: string;
  /** 문의 이메일(푸터). 비우면 "" (보이지 않음). */
  contactEmail: string;
  /** 개인정보 보호책임자(처리방침 9조). 1~50자. */
  privacyOfficer: string;
  /** 개인정보 문의 이메일(처리방침 9조). 비우면 "" ("공개 전에 적습니다" 문구가 남는다). */
  privacyEmail: string;
  /** 검색 결과·공유 미리보기에 나오는 사이트 설명(첫 화면 meta description, og:description). 1~150자. */
  siteDescription: string;
  /** 기본 공유 이미지(사진 media id, POST /api/media/images로 올린 것). 대표 사진 없는 글과 첫 화면의 og:image. 없으면 null. */
  shareImageId: string | null;
  /** 마지막으로 저장한 시각. 한 번도 저장하지 않았으면 null(기본값). */
  updatedAt: string | null;
}

export type SiteSettingsBody = Omit<SiteSettings, "updatedAt">;
