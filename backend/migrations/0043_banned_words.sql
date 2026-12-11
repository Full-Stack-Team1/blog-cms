-- Migration number: 0043 	 2026-12-12
-- 금칙어 (#436, button_action.md 10-11, 팀장 2026-12-12). 사이트 전체에서 쓸 수 없는 말. 소문자로 저장하고 대소문자를 가리지 않고 찾는다.
CREATE TABLE banned_words (
  word TEXT PRIMARY KEY CHECK (length(word) BETWEEN 1 AND 30),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;
