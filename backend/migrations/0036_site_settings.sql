-- Migration number: 0036 	 2026-12-10
-- 사이트 정보 (api/site-settings.ts): 운영자가 고치는 사이트 전체 값. 한 줄(id = 1)만 둔다.
-- 줄이 없으면 서버가 기본값(routes/site-settings-schema.ts SITE_DEFAULTS)으로 답한다.
CREATE TABLE site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  service_intro TEXT NOT NULL CHECK (length(service_intro) BETWEEN 1 AND 200),
  operator_name TEXT NOT NULL CHECK (length(operator_name) BETWEEN 1 AND 50),
  contact_email TEXT NOT NULL CHECK (length(contact_email) <= 254),
  privacy_officer TEXT NOT NULL CHECK (length(privacy_officer) BETWEEN 1 AND 50),
  privacy_email TEXT NOT NULL CHECK (length(privacy_email) <= 254),
  -- 검색·공유: 첫 화면 설명(meta description·og:description)과 기본 공유 이미지(media id, 0005). 이미지는 대표 사진 없는 글과
  -- 첫 화면의 og:image가 되고, routes/media.ts USED_OUTSIDE_POSTS가 이 칸을 봐서 누구나 볼 수 있고 정리 작업이 지우지 않는다.
  site_description TEXT NOT NULL CHECK (length(site_description) BETWEEN 1 AND 150),
  share_image_id TEXT,
  -- 마지막으로 저장한 관리자(users id, 0010)와 시각. 번호대가 달라 외래 키는 두지 않는다(공동작업규칙 D1 절).
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
