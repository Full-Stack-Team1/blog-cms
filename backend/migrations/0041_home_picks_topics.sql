-- Migration number: 0041 	 2026-12-12
-- 블로그 홈 관리 더하기 (#434, button_action.md 8-10·8-18·10-6·10-8, 팀장 2026-12-12).
-- picked_by·created_by는 users id(0010), post_id는 posts id이고 FK를 걸지 않는다(공동작업규칙 D1 절).

-- 글 주제 목록(전에는 front TOPICS에 고정). grp는 글쓰기 주제 고르기·주제별 보기의 묶음(열) 1~4, position은 전체 순서.
-- 이름을 바꾸면 posts.topic·user_publish_defaults.topic·hidden_topics도 같이 바꾼다(home-layout.ts).
CREATE TABLE blog_topics (
  name TEXT PRIMARY KEY CHECK (length(name) BETWEEN 1 AND 30),
  grp INTEGER NOT NULL CHECK (grp BETWEEN 1 AND 4),
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;
INSERT INTO blog_topics (name, grp, position) VALUES
  ('문학·책', 1, 1),
  ('영화', 1, 2),
  ('미술·디자인', 1, 3),
  ('공연·전시', 1, 4),
  ('음악', 1, 5),
  ('드라마', 1, 6),
  ('스타·연예인', 1, 7),
  ('만화·애니', 1, 8),
  ('방송', 1, 9),
  ('일상·생각', 2, 10),
  ('육아·결혼', 2, 11),
  ('반려동물', 2, 12),
  ('좋은글·이미지', 2, 13),
  ('패션·미용', 2, 14),
  ('인테리어·DIY', 2, 15),
  ('요리·레시피', 2, 16),
  ('상품리뷰', 2, 17),
  ('원예·재배', 2, 18),
  ('게임', 3, 19),
  ('스포츠', 3, 20),
  ('사진', 3, 21),
  ('자동차', 3, 22),
  ('취미', 3, 23),
  ('국내여행', 3, 24),
  ('세계여행', 3, 25),
  ('맛집', 3, 26),
  ('IT·컴퓨터', 4, 27),
  ('사회·정치', 4, 28),
  ('건강·의학', 4, 29),
  ('비즈니스·경제', 4, 30),
  ('어학·외국어', 4, 31),
  ('교육·학문', 4, 32);

-- 운영자가 고른 오늘의 블로그(공개 글, 5개까지, 순서대로).
CREATE TABLE home_featured (
  post_id TEXT PRIMARY KEY,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 5),
  picked_by TEXT NOT NULL,
  picked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

-- 운영자 묶음: 핫토픽 띠 앞 페이지(kind hot, 글 3개까지) · FOCUS(kind focus, 글 5개까지). 종류마다 5묶음까지.
CREATE TABLE home_collections (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('hot', 'focus')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 40),
  lead TEXT NOT NULL DEFAULT '' CHECK (length(lead) <= 100),
  position INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE home_collection_posts (
  collection_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (collection_id, post_id)
) WITHOUT ROWID;

-- blog's issue 위에 고정. 목록은 고정 글 먼저, 그다음 새 글부터.
ALTER TABLE site_issues ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1));
DROP INDEX site_issues_list;
CREATE INDEX site_issues_list ON site_issues (pinned DESC, created_at DESC, id DESC) WHERE deleted_at IS NULL;
