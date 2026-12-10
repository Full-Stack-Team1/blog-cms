-- Migration number: 0009 	 2026-12-10
-- 정민성 번호대의 마지막 파일(팀장님 결정 2026-12-09, AGENTS.md 4절): 새 표 두 개만 만든다. 다른 표는 건드리지 않는다.

-- 수정 이력 (#332, 명세 (1)-선택2): 발행한 글을 고칠 때마다 고치기 전 제목·본문을 한 판으로 남긴다.
-- revision은 그 판이 글에 저장되어 있던 때의 posts.revision. 글마다 최근 50판(posts.ts가 같은 batch에서 오래된 판을 지움).
-- post_id는 posts id, 외래 키 없음(posts는 지우지 않고 휴지통으로만 보낸다).
CREATE TABLE post_revisions (
  post_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 100),
  doc TEXT NOT NULL CHECK (json_valid(doc)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (post_id, revision)
) WITHOUT ROWID;

-- 발행 기본값 (남은 작업 4번, 1-3 "이 설정을 기본값으로 유지"): 사용자당 한 줄. 이 PR은 표만 만들고 발행 기본값 PR이 쓴다.
-- visibility는 보호를 뺀 네 값(보호는 글마다 비밀번호가 필요해서 기본값으로 두지 않는다). options는 발행 창 체크 다섯 개의 JSON.
CREATE TABLE user_publish_defaults (
  user_id TEXT PRIMARY KEY,
  category_id TEXT,
  topic TEXT CHECK (topic IS NULL OR length(topic) <= 30),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','neighbor','mutual','private')),
  options TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(options)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
