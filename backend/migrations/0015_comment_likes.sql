-- Migration number: 0015 	 2026-12-09
-- 댓글 좋아요 (button_action.md 8-3 ♡, 공동작업규칙 4절 2026-12-09 배분 박세웅 2번, #261). One row per person per comment.
-- comment_id is a comments id (0013) and user_id a users id (0010). No foreign keys, like 0013: comments are only marked
-- deleted (deleted_at), so a liked row never loses its comment, and the likes stay for a restore from the trash (8-13).
-- A new table, so no other table is rebuilt (공동작업규칙 D1 절, 2026-12-09).
CREATE TABLE comment_likes (
  comment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- One like per person per comment; also finds a comment's count and "did I like it" without another index.
  PRIMARY KEY (comment_id, user_id)
) WITHOUT ROWID;
