-- Migration number: 0016 	 2026-12-10
-- 스팸 필터·차단된 댓글 (button_action.md 8-13 스팸필터 4칸, 8-15 차단 설정·차단된 글목록, #329 ②).
-- comment_spam_filters: one row per blog owner, the four lists as one JSON value { ip, site, body, name } (PUT replaces it
-- whole). user_id is a users id (0010); no foreign key, like 0013·0015. A missing row means no filters.
-- comments.spam: which filters caught the comment (a JSON list such as ["body"]), NULL for every other comment. Added with
-- ALTER TABLE so comments is not rebuilt (공동작업규칙 D1 절, 2026-12-09). The writer's IP is never stored anywhere.
CREATE TABLE comment_spam_filters (
  user_id TEXT PRIMARY KEY,
  filters TEXT NOT NULL CHECK (json_valid(filters)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

ALTER TABLE comments ADD COLUMN spam TEXT CHECK (spam IS NULL OR json_valid(spam));
