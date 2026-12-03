-- Migration number: 0020 	 2026-11-25
-- 블로그 꾸미기·설정 (button_action.md 8-13, 8-15). One row per user: the settings document as JSON and a revision
-- for If-Match. A user with no row has the screens' starting values (backend/src/routes/blog-settings-schema.ts).
-- Other areas add their own sections to the same document (category, comments, address …), so no column per setting.
-- user_id is the users table's id; no foreign key, so this file does not depend on the users migration (0010~).
CREATE TABLE blog_settings (
  user_id TEXT PRIMARY KEY,
  settings TEXT NOT NULL CHECK (json_valid(settings)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
