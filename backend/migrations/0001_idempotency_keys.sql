-- Migration number: 0001 	 2026-11-25
-- Write requests carry an Idempotency-Key header. The first answer is kept here for 24 hours so the same request
-- sent again (retry, double click) is answered without saving twice (button_action.md 0절 "쓰기 중복 방지", 0-2절).
CREATE TABLE idempotency_keys (
  user_id TEXT NOT NULL,
  idem_key TEXT NOT NULL CHECK (length(idem_key) BETWEEN 8 AND 80),
  request_hash TEXT NOT NULL,             -- SHA-256 of method + path + body; same key with another body is a 409
  status INTEGER NOT NULL,                -- HTTP status of the first answer
  response TEXT NOT NULL CHECK (json_valid(response)),  -- body of the first answer
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, idem_key)
);
-- The hourly clean-up deletes rows older than 24 hours by created_at.
CREATE INDEX idempotency_keys_created ON idempotency_keys (created_at);
