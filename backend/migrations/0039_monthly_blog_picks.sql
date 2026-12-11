-- Migration number: 0039 	 2026-12-12
-- 이달의 블로그 운영자 선정 (#430, button_action.md 10-2, 팀장 2026-12-12). 운영자가 달마다 고른 블로그(회원)를 순서대로 둔다.
-- 고른 줄이 있는 달은 GET /api/home/monthly-blogs가 이 순서로 보이고, 없는 달은 지금처럼 공개 글이 많은 순으로 자동이다.
-- month는 한국 시각 'YYYY-MM'. user_id·picked_by는 users id(0010)이고 FK를 걸지 않는다(공동작업규칙 D1 절).
CREATE TABLE monthly_blog_picks (
  month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  user_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 8),
  picked_by TEXT NOT NULL,
  picked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (month, user_id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX monthly_blog_picks_order ON monthly_blog_picks (month, position);
-- 달마다 마지막으로 선정을 바꾼 운영자와 시각(빈 목록으로 저장해 자동으로 돌린 것도 남는다).
CREATE TABLE monthly_blog_pick_months (
  month TEXT PRIMARY KEY,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;
