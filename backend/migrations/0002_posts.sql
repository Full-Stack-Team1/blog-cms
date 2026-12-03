-- Migration number: 0002 	 2026-12-03
-- 글 (button_action.md 0-2). 임시저장 글은 status='DRAFT' 행이다(post_drafts 표는 만들지 않는다, 2026-11-25 결정).
-- content는 TipTap 문서 JSON(0-1), plain_text는 검색용 글자. author_id는 users 표의 id지만 번호대가 달라 외래 키를 두지 않는다.
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 100),
  slug TEXT CHECK (slug IS NULL OR length(slug) <= 200),
  content TEXT NOT NULL CHECK (json_valid(content)),
  plain_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public','neighbor','mutual','private')),
  category_id TEXT,
  topic TEXT CHECK (topic IS NULL OR length(topic) <= 30),
  allow_comment INTEGER NOT NULL DEFAULT 1 CHECK (allow_comment IN (0,1)),
  allow_like INTEGER NOT NULL DEFAULT 1 CHECK (allow_like IN (0,1)),
  allow_search INTEGER NOT NULL DEFAULT 1 CHECK (allow_search IN (0,1)),
  allow_share INTEGER NOT NULL DEFAULT 1 CHECK (allow_share IN (0,1)),
  allow_external INTEGER NOT NULL DEFAULT 1 CHECK (allow_external IN (0,1)),
  is_notice INTEGER NOT NULL DEFAULT 0 CHECK (is_notice IN (0,1)),
  cover_photo_id TEXT,
  publish_at TEXT,
  published_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT  -- 발행한 글의 휴지통(지운 시각). 임시저장 글은 완전 삭제한다(button_action.md 0-2)
);
-- 내 임시저장 목록(최신순·오래된순)과 글 관리 목록.
CREATE INDEX posts_author_status_updated ON posts (author_id, status, updated_at);
-- 글 주소(슬러그)는 사이트 전체에서 하나. 임시저장 글은 NULL이라 겹쳐도 된다.
CREATE UNIQUE INDEX posts_slug ON posts (slug) WHERE slug IS NOT NULL;
-- 블로그 글 목록 정렬(발행 순).
CREATE INDEX posts_author_status_published ON posts (author_id, status, published_at);
