-- Migration number: 0045 	 2026-12-16
-- 함께 쓰는 카테고리와 운영자 삭제 (button_action.md 1-3·10-15, 팀장 2026-12-16).
-- 카테고리는 그대로 회원마다 한 줄(categories)이고, 같은 이름이면 같은 카테고리로 본다(대소문자 무시). 표만 더한다.

-- 운영자가 지운 기록: 무엇을, 왜, 누가, 글 몇 개가 카테고리 없음이 되었는지.
CREATE TABLE category_removals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 100),
  post_count INTEGER NOT NULL DEFAULT 0,
  removed_by TEXT NOT NULL,
  removed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX category_removals_at ON category_removals (removed_at DESC);

-- 카테고리를 잃은 글마다 하나. 작성자가 그 글을 처음 열 때 한 번 보여 주고 [확인]하면 지운다.
CREATE TABLE post_category_notices (
  post_id TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

-- 이름으로 모아 보기(운영자 목록·함께 쓰는 목록)와 카테고리별 글 찾기.
CREATE INDEX categories_name ON categories (name COLLATE NOCASE);
CREATE INDEX posts_category ON posts (category_id) WHERE category_id IS NOT NULL;
