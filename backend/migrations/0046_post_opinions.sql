-- Migration number: 0046 	 2026-12-20
-- 문장 의견과 토론(문단 하이라이트, #610, 팀장 2026-12-20). 글의 한 문장(quote)에 단 의견과 그 답글.
-- 위치는 글자 번호가 아니라 고른 문장과 앞뒤 글자로 저장한다. 글을 고쳐도 문장이 남아 있으면 다시 찾을 수 있다.
CREATE TABLE post_opinions (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  -- NULL이면 문장에 단 의견, 있으면 그 의견의 답글(한 단계).
  parent_id TEXT,
  quote TEXT NOT NULL DEFAULT '' CHECK (length(quote) <= 500),
  before_text TEXT NOT NULL DEFAULT '' CHECK (length(before_text) <= 40),
  after_text TEXT NOT NULL DEFAULT '' CHECK (length(after_text) <= 40),
  text TEXT NOT NULL CHECK (length(text) <= 1000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  deleted_by TEXT,
  -- 스팸 필터에 걸린 칸(JSON). 걸린 의견은 저장과 함께 지운 상태가 된다.
  spam TEXT,
  CHECK ((parent_id IS NULL) = (length(quote) > 0))
);
-- 글 하나의 의견을 오래된 순으로, 의견 하나의 답글을 오래된 순으로.
CREATE INDEX post_opinions_post ON post_opinions (post_id, parent_id, created_at, id);
-- 탈퇴할 때 내 의견 찾기.
CREATE INDEX post_opinions_user ON post_opinions (user_id);
