-- Migration number: 0004 	 2026-12-03
-- 카테고리 (button_action.md 8-13 "카테고리 관리", 8-5, 1-3). 사용자마다 2단(카테고리 > 하위 카테고리) 트리, 합쳐서 500개까지.
-- [변경사항 저장]은 트리 전체를 통째로 보내므로(PUT /api/categories), 저장할 때 위 단을 먼저 넣고 빠진 것을 지운다.
-- parent_id는 외래 키를 두지 않는다: 저장 API가 트리를 통째로 맞추므로(보내지 않은 id는 지움) 위 단 없는 하위 줄이 생기지 않는다.
-- 같은 사람의 트리인지는 저장 API가 확인한다(남의 id는 400).
CREATE TABLE categories (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  user_id TEXT NOT NULL,
  parent_id TEXT,                         -- NULL이면 위 단
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  position INTEGER NOT NULL CHECK (position >= 0),  -- 같은 단 안의 순서(0부터)
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX categories_user ON categories (user_id, parent_id, position);

-- 사용자마다 카테고리 트리 전체의 revision(If-Match). 한 번도 저장하지 않은 사람은 줄이 없고 revision 1로 본다.
CREATE TABLE category_trees (
  user_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
