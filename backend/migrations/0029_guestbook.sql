-- Migration number: 0029 	 2026-12-09
-- 방명록 (공동작업규칙 4절 2026-12-09 배분 최성원, button_action.md 8-13 "방명록 관리"). 한 줄 = 블로그 하나에 남긴 글 하나.
-- blog_id는 방명록 주인, user_id는 쓴 사람(둘 다 users id). 다른 번호대 표라 외래 키를 두지 않는다(0013 comments와 같음).
-- 지우면 deleted_at만 적는다(방명록 휴지통·복구). 영구 삭제는 휴지통에서만 줄을 지운다.
CREATE TABLE guestbook (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  blog_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  -- Trimmed; length() counts characters, as the API does.
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,
  deleted_by TEXT
);
-- 블로그의 방명록 목록·관리·휴지통: 최신순, 같은 시각은 id로.
CREATE INDEX guestbook_blog ON guestbook (blog_id, created_at, id);
