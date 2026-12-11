-- Migration number: 0017 	 2026-12-11
-- 블로그 프로필 사진 네 칸 (#376, button_action.md 8-5·8-6·8-13, 명세 (2)-필수1 "프로필 수정"): 프로필 사진(image)·커버·아이콘·파비콘.
-- Each is a media id (0005, an IMAGE the owner uploaded) or NULL for none. The column names were agreed in #201 with 정민성.
-- No foreign key to media (공동작업규칙 D1 절: tables of different number ranges do not reference each other); PATCH /api/blog
-- checks "my IMAGE" in its own write, and media.ts USED_OUTSIDE_POSTS counts these columns so the clean-up job (#201) keeps them.
-- Added with ALTER TABLE: blog_profiles (0014) is not made again.
ALTER TABLE blog_profiles ADD COLUMN avatar_media_id TEXT;
ALTER TABLE blog_profiles ADD COLUMN cover_media_id TEXT;
ALTER TABLE blog_profiles ADD COLUMN icon_media_id TEXT;
ALTER TABLE blog_profiles ADD COLUMN favicon_media_id TEXT;
-- "Is this photo used by a profile?" (USED_OUTSIDE_POSTS, one EXISTS per column) for every media row the clean-up job looks at.
CREATE INDEX blog_profiles_avatar_media ON blog_profiles (avatar_media_id) WHERE avatar_media_id IS NOT NULL;
CREATE INDEX blog_profiles_cover_media ON blog_profiles (cover_media_id) WHERE cover_media_id IS NOT NULL;
CREATE INDEX blog_profiles_icon_media ON blog_profiles (icon_media_id) WHERE icon_media_id IS NOT NULL;
CREATE INDEX blog_profiles_favicon_media ON blog_profiles (favicon_media_id) WHERE favicon_media_id IS NOT NULL;
