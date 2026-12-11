-- Migration number: 0042 	 2026-12-12
-- 문의하기·고객센터 (#435, button_action.md 8-19·10-9, 팀장 2026-12-12). user_id·author_id는 users id(0010)이고 FK를 걸지 않는다.

-- 회원 한 사람의 문의 하나(대화방). status: open 답변 대기 · answered 답변함 · closed 닫힘.
CREATE TABLE support_threads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- 회원·운영자가 마지막으로 연 시각(새 답변·새 문의 표시).
  user_read_at TEXT,
  staff_read_at TEXT
);
CREATE INDEX support_threads_user ON support_threads (user_id, last_message_at DESC);
CREATE INDEX support_threads_status ON support_threads (status, last_message_at DESC);

CREATE TABLE support_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  from_staff INTEGER NOT NULL CHECK (from_staff IN (0, 1)),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX support_messages_thread ON support_messages (thread_id, created_at, id);
