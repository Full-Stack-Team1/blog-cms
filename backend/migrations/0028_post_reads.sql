-- Migration number: 0028 	 2026-12-09
-- 통계 원본 (button_action.md 8-8, 공동작업규칙 4절 최성원): one row each time someone reads another person's post.
-- blog_id is the post's author (a users id, 0010) and post_id a posts id (0002); no foreign keys (공동작업규칙 D1 절:
-- tables of different number ranges do not reference each other). Reading is signed in only, so viewer_id is always a user.
-- 0026·0027 are taken by 글 공감·북마크 (feat/backend-reaction-*), so this is 0028.
CREATE TABLE post_reads (
  id INTEGER PRIMARY KEY,
  post_id TEXT NOT NULL,
  blog_id TEXT NOT NULL,
  viewer_id TEXT NOT NULL,
  -- The page the reader came from (outside this site), for 유입 채널·키워드·경로. NULL when unknown.
  referrer TEXT CHECK (referrer IS NULL OR length(referrer) <= 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Every statistic is one blog over a span of time.
CREATE INDEX post_reads_blog_created ON post_reads (blog_id, created_at);
-- "Read this post in the last 30 minutes already?" before a new row.
CREATE INDEX post_reads_viewer_post_created ON post_reads (viewer_id, post_id, created_at);
