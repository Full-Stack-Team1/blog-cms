-- Migration number: 0038 	 2026-12-11
-- 운영자가 취소한 예약 발행(운영자 화면 /moderator/scheduled). 취소하면 글의 publish_at을 비우고(글은 임시저장으로 남음) 여기에 사유를 남긴다.
-- 작성자에게는 같은 사유로 운영자 쪽지(0037)를 보낸다. post_id·author_id·admin_id는 FK를 걸지 않는다(글이 지워져도 기록은 남김).
CREATE TABLE post_schedule_cancels (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  admin_id TEXT NOT NULL,
  title TEXT NOT NULL,
  publish_at TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX post_schedule_cancels_post ON post_schedule_cancels (post_id, created_at);
-- 예약 발행 목록(예약 시각 순)이 쓰는 인덱스.
CREATE INDEX posts_scheduled ON posts (publish_at, id) WHERE publish_at IS NOT NULL;
