-- Migration number: 0021 	 2026-11-25
-- 알림 (button_action.md 8-9, 8-10). One row per notification for the user who receives it.
-- user_id, actor_id and post_id are ids of the users/posts tables; no foreign keys, so this file does not depend on
-- those migrations (공동작업규칙 D1 절: tables of different number ranges do not reference each other).
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,                  -- who receives it
  kind TEXT NOT NULL CHECK (kind IN ('like','comment','neighbor')),
  actor_id TEXT NOT NULL,                 -- who did it
  post_id TEXT,                           -- like·comment: the post; neighbor: NULL
  read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
-- My list (newest first) and the cursor (created_at, id) use this index.
CREATE INDEX notifications_user_created ON notifications (user_id, created_at, id);
