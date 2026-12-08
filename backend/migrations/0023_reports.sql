-- Migration number: 0023 	 2026-12-08
-- 공용 신고 (명세 (2)-필수2 "댓글 신고", button_action.md 8-2 [신고하기]). 글·댓글(나중에 1:1 대화까지) 신고를 한 표에 모은다.
-- target_id는 posts(0002)·comments(0013)의 id지만 번호대가 달라 외래 키를 두지 않는다(공동작업규칙 D1 절).
-- 대상이 지워져도 신고 기록과 처리 기록은 남는다.
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  -- 'comment'는 댓글 신고(feat/backend-comment-report)가, 'dm_room'·'dm_message'는 1:1 대화 작업이 받기 시작한다.
  -- 그전에는 API가 400으로 막는다. 표를 다시 만들지 않도록 종류는 지금 함께 적어 둔다.
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment','dm_room','dm_message')),
  target_id TEXT NOT NULL CHECK (length(target_id) BETWEEN 1 AND 64),
  reason TEXT NOT NULL CHECK (reason IN ('spam','abuse','sexual','privacy','copyright','illegal','other')),
  detail TEXT CHECK (detail IS NULL OR length(detail) BETWEEN 1 AND 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','dismissed','resolved')),
  -- 처리한 관리자·시각·사유. 처리 전에는 셋 다 비어 있고, 처리하면 셋 다 채운다.
  resolved_by TEXT,
  resolved_at TEXT,
  resolve_reason TEXT CHECK (resolve_reason IS NULL OR length(resolve_reason) BETWEEN 2 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- 기타는 설명 필수(detail이 NULL이면 위 CHECK가 통과해 버리므로 여기서 함께 확인).
  CHECK (reason <> 'other' OR (detail IS NOT NULL AND length(detail) >= 2)),
  CHECK ((status = 'pending') = (resolved_by IS NULL)),
  CHECK ((resolved_by IS NULL) = (resolved_at IS NULL) AND (resolved_by IS NULL) = (resolve_reason IS NULL))
);
-- 운영자 신고 목록: 상태별 최신순(status 거르기)과 전체 최신순.
CREATE INDEX reports_status_created ON reports (status, created_at, id);
CREATE INDEX reports_created ON reports (created_at, id);
-- 처리 전 같은 사람이 같은 대상을 두 번 신고하지 못하게 한다(두 번째는 첫 신고를 돌려줌).
CREATE UNIQUE INDEX reports_once ON reports (reporter_id, target_type, target_id) WHERE status = 'pending';
