-- Migration number: 0037 	 2026-12-10
-- 운영자 쪽지(운영자 화면 /moderator/messages). 운영자가 고른 회원들에게 제목·내용을 보낸다. 받은 사람은 블로그 메시지 목록 맨 위 "운영자" 대화에서 읽는다(답장 없음).
-- sender_id·user_id는 users 표의 id다. FK는 걸지 않는다(공동작업규칙 D1 절: 다른 번호대의 표는 서로 참조하지 않는다).
CREATE TABLE operator_notes (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX operator_notes_created ON operator_notes (created_at, id);

-- 받는 사람 한 명에 한 줄. read_at은 받은 사람이 읽은 시각(아직 안 읽었으면 NULL).
CREATE TABLE operator_note_recipients (
  note_id TEXT NOT NULL REFERENCES operator_notes (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  read_at TEXT,
  PRIMARY KEY (note_id, user_id)
);
-- 회원 상세의 "받은 쪽지"와 받은 사람의 쪽지함이 이 인덱스를 쓴다.
CREATE INDEX operator_note_recipients_user ON operator_note_recipients (user_id, note_id);
