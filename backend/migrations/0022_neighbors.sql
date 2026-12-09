-- Migration number: 0022 	 2026-11-25
-- 이웃 (button_action.md 8-7): one row = "user_id added target_id as a neighbor". 서로이웃 = both rows exist (not stored).
-- user_id/target_id are ids of the users table; no foreign keys, so this file does not depend on the users migration
-- (공동작업규칙 D1 절: tables of different number ranges do not reference each other).
CREATE TABLE neighbor_groups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, name)
);

CREATE TABLE neighbors (
  user_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  group_id TEXT REFERENCES neighbor_groups (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, target_id),
  CHECK (user_id <> target_id)
);
-- "나를 추가한" list and the 서로이웃 check look rows up by target_id.
CREATE INDEX neighbors_target_created ON neighbors (target_id, created_at);
CREATE INDEX neighbors_user_created ON neighbors (user_id, created_at);
