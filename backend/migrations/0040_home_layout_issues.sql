-- Migration number: 0040 	 2026-12-12
-- 블로그 홈 배치·주제 숨기기·blog's issue 게시판 (#433, button_action.md 8-10·8-18·10-6·10-7, 팀장 2026-12-12).
-- user_id·author_id·updated_by·hidden_by는 users id(0010)이고 FK를 걸지 않는다(공동작업규칙 D1 절).

-- 넓은 화면 블로그 홈 영역의 순서와 보이기. 줄이 없으면 hot → popular → neighbor → focus, 모두 보임.
CREATE TABLE home_sections (
  key TEXT PRIMARY KEY CHECK (key IN ('hot', 'popular', 'neighbor', 'focus')),
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 4),
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

-- 운영자가 숨긴 글 주제(posts.topic과 같은 글자). 주제별 보기·글쓰기 고르기·핫토픽에서 빠지고, 그 주제로 검색하면 빈 목록.
CREATE TABLE hidden_topics (
  topic TEXT PRIMARY KEY CHECK (length(topic) BETWEEN 1 AND 30),
  hidden_by TEXT NOT NULL,
  hidden_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

-- blog's issue: 운영자만 쓰는 블로그 소식. 지우면 deleted_at만 채운다.
CREATE TABLE site_issues (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
  comments_allowed INTEGER NOT NULL DEFAULT 1 CHECK (comments_allowed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
-- 목록(새 글부터)이 쓰는 인덱스.
CREATE INDEX site_issues_list ON site_issues (created_at DESC, id DESC) WHERE deleted_at IS NULL;

-- blog's issue 댓글. 회원만, 댓글을 허용한 글에만. 지우면 deleted_at만 채운다.
CREATE TABLE site_issue_comments (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX site_issue_comments_issue ON site_issue_comments (issue_id, created_at, id);
