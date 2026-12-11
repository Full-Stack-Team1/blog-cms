-- Migration number: 0014 	 2026-12-09
-- 블로그 프로필 (명세 (2)-필수1 "프로필 수정", #108, button_action.md 8-5·8-6·8-15). One row per user: the blog name and intro.
-- The 별명 is users.nickname (0011) only, so the sign-up nickname and the blog 별명 never drift apart.
-- A user with no row has no blog name yet (the screen shows "<닉네임>님의 블로그") and an empty intro, at revision 1.
-- user_id is the users table's id; no foreign key (공동작업규칙 D1 절: tables of different number ranges do not reference each other).
CREATE TABLE blog_profiles (
  user_id TEXT PRIMARY KEY,
  -- Trimmed; NULL until the owner names the blog. 25 is the blog settings 블로그명 box (front/src/dummy/blog-settings.ts BLOG_INFO_MAX.name).
  title TEXT CHECK (title IS NULL OR length(title) BETWEEN 1 AND 25),
  -- Trimmed; empty allowed. 200 is the 소개글 box (BLOG_INFO_MAX.intro).
  intro TEXT NOT NULL DEFAULT '' CHECK (length(intro) <= 200),
  -- If-Match for the edit screens (8-6 "[적용]"); covers the nickname too, since one PATCH saves all three.
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
