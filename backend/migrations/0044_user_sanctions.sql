-- Migration number: 0044 	 2026-12-12
-- 회원 차단·활동정지와 매니저 (#477, 팀장 2026-12-12). users 표(0010, role CHECK user·admin)는 그대로 두고 표를 따로 둔다:
-- users를 다시 만들면 users를 가리키는 표가 많아 운영 DB에서 위험하다.
-- user_sanctions: 회원 한 명에 제재 하나. kind ban(차단: 로그인 불가) · suspend(활동정지: 글·댓글·방명록 쓰기 불가, 쪽지는 됨).
-- until이 NULL이면 영구, 아니면 그 시각이 지나면 저절로 풀린다(읽을 때 until > 지금만 본다). [해제]는 행을 지운다.
CREATE TABLE user_sanctions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('ban', 'suspend')),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 200),
  days INTEGER CHECK (days IS NULL OR days BETWEEN 1 AND 3650),
  until TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;

-- user_managers: 매니저(운영자 아래 단계). 사용자 관리에서 활동정지·해제만 할 수 있다. 운영자는 users.role = 'admin' 그대로.
CREATE TABLE user_managers (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) WITHOUT ROWID;
