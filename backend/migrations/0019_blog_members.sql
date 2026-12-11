-- Migration number: 0019 	 2026-12-11
-- 팀블로그 (button_action.md 8-13 팀블로그, 팀장 2026-12-11): people the blog owner invited to the blog's team.
-- One row per (blog, person). The owner is not a row. status: invited (waiting for an answer) → active (accepted). Declining,
-- leaving, removing and cancelling delete the row. blog_id and user_id are users ids (0010); no foreign keys
-- (공동작업규칙 D1 절: tables of different number ranges do not reference each other).
CREATE TABLE blog_members (
  blog_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('manager', 'editor')),
  status TEXT NOT NULL CHECK (status IN ('invited', 'active')),
  invited_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  joined_at TEXT,
  CHECK (blog_id <> user_id),
  PRIMARY KEY (blog_id, user_id)
) WITHOUT ROWID;
-- "Which teams invited me or have me" (GET /api/me/teams).
CREATE INDEX blog_members_user ON blog_members (user_id, status);
