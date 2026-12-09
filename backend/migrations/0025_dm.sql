-- Migration number: 0025 	 2026-12-08
-- 회원 간 1:1 대화(DM) (docs/dm-chat-design.md 4-1). user ids and post ids are ids of the users/posts tables; no
-- foreign keys to them (공동작업규칙 D1 절: tables of different number ranges do not reference each other).

-- 두 사람 사이 방은 하나(D1). user_a_id < user_b_id 로 정렬해 저장한다.
CREATE TABLE dm_rooms (
  id TEXT PRIMARY KEY,
  user_a_id TEXT NOT NULL,
  user_b_id TEXT NOT NULL,
  last_message_at TEXT,                       -- 목록 정렬(아직 메시지가 없으면 NULL)
  last_message_preview TEXT NOT NULL DEFAULT '' CHECK (length(last_message_preview) <= 100),
  a_hidden_at TEXT,                           -- D8: A가 목록에서 숨긴 시각(새 메시지가 오면 NULL로)
  b_hidden_at TEXT,
  a_last_read_at TEXT,                        -- 읽음 기준선(이 시각까지의 메시지는 읽음)
  b_last_read_at TEXT,
  admin_blocked INTEGER NOT NULL DEFAULT 0 CHECK (admin_blocked IN (0,1)),  -- R11 운영자 차단
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX dm_rooms_a_last ON dm_rooms (user_a_id, last_message_at);
CREATE INDEX dm_rooms_b_last ON dm_rooms (user_b_id, last_message_at);

CREATE TABLE dm_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES dm_rooms (id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text','post')),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
  post_id TEXT,                               -- kind='post'일 때만
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((kind = 'post') = (post_id IS NOT NULL)),
  CHECK (kind = 'post' OR length(body) >= 1)
);
CREATE INDEX dm_messages_room_created ON dm_messages (room_id, created_at, id);
-- 보내기 제한(D7, 1분 10개)을 셀 때 쓴다.
CREATE INDEX dm_messages_sender_created ON dm_messages (sender_id, created_at);

-- 회원 차단(R1). 한쪽이라도 막으면 그 방에 서로 못 보낸다.
CREATE TABLE user_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- 운영자 열람·조치 기록(R11). 지운 방의 기록도 남아야 하므로 FK를 걸지 않는다.
CREATE TABLE dm_admin_log (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view','block','unblock','delete','report_dismiss','report_act')),
  reason TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 2 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX dm_admin_log_room ON dm_admin_log (room_id, created_at);
