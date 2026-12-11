-- Migration number: 0026 	 2026-12-09
-- 글 공감 ♡ (button_action.md 8-4, 공동작업규칙 4절 2026-12-09 배분 최성원). One row per person per post.
-- post_id is a posts id (0002) and user_id a users id (0010). No foreign keys (공동작업규칙 D1 절: tables of different
-- number ranges do not reference each other); a trashed post keeps its likes for a restore. A new table, so no other
-- table is rebuilt.
CREATE TABLE post_likes (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- One like per person per post; also finds a post's count and "did I like it" without another index.
  PRIMARY KEY (post_id, user_id)
) WITHOUT ROWID;
