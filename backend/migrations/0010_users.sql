-- Migration number: 0010 	 2026-12-03
-- 사용자 (명세 (2)-필수1·필수2, button_action.md 0절 "로그인"·0-2절 users). One row per person.
-- Other areas keep user ids in their own tables without foreign keys to this one
-- (공동작업규칙 D1 절: tables of different number ranges do not reference each other).
CREATE TABLE users (
  -- crypto.randomUUID(); the same [A-Za-z0-9_-]{1,64} shape other APIs accept as a user id.
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  -- Trimmed and lower-cased before saving, so "A@x.com " and "a@x.com" are one account.
  email TEXT NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  -- bcrypt hash only, never the password itself. NULL when the account signs in with Google only.
  password_hash TEXT CHECK (password_hash IS NULL OR password_hash LIKE '$2_$%'),
  -- Google account id (filled by feat/backend-auth-google-login).
  google_id TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- Every account has at least one way to sign in.
  CHECK (password_hash IS NOT NULL OR google_id IS NOT NULL)
);
