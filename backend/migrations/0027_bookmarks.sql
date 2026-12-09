-- Migration number: 0027 	 2026-12-09
-- 책갈피(북마크) (button_action.md 8-14, 공동작업규칙 4절 2026-12-09 배분 최성원). One row per person per post.
-- user_id is a users id (0010) and post_id a posts id (0002). No foreign keys (공동작업규칙 D1 절: tables of different
-- number ranges do not reference each other); a post that goes away simply drops out of the list (the list joins posts).
-- A new table, so no other table is rebuilt.
CREATE TABLE bookmarks (
  user_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- One bookmark per person per post; also answers "did I bookmark it" for a list of posts.
  PRIMARY KEY (user_id, post_id)
) WITHOUT ROWID;

-- ☰ 북마크: my bookmarks, newest first, a page at a time (created_at, post_id) < cursor.
CREATE INDEX bookmarks_user_created ON bookmarks (user_id, created_at, post_id);
