-- Migration number: 0018 	 2026-12-11
-- 홈편집 전화번호·보이기/숨기기·기본 뷰 (#390, button_action.md 8-5·8-6, 명세 (2)-필수1 "프로필 수정").
-- Added with ALTER TABLE: blog_profiles (0014) is not made again. A user with no row reads as no phone, every section shown, 'card'.
-- The phone is personal data: it is saved only with consent (phone_consented_at) and shown to others only when phone_public is 1.
ALTER TABLE blog_profiles ADD COLUMN phone TEXT CHECK (phone IS NULL OR length(phone) BETWEEN 1 AND 20);
ALTER TABLE blog_profiles ADD COLUMN phone_public INTEGER NOT NULL DEFAULT 0 CHECK (phone_public IN (0, 1));
-- When the owner agreed to "개인정보 수집 및 이용 안내" for the saved phone; NULL when there is no phone.
ALTER TABLE blog_profiles ADD COLUMN phone_consented_at TEXT;
-- JSON [{ "key": "intro"|"popular", "visible": true|false }] for both sections; NULL until first saved (all shown).
ALTER TABLE blog_profiles ADD COLUMN sections TEXT CHECK (sections IS NULL OR json_valid(sections));
-- The list view the blog opens with (8-5 보기 3개). 'card' is the screen's default (front/src/hooks/use-blog.ts).
ALTER TABLE blog_profiles ADD COLUMN default_view TEXT NOT NULL DEFAULT 'card' CHECK (default_view IN ('grid', 'list', 'card'));
