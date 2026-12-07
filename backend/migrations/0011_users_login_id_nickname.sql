-- Migration number: 0011 	 2026-12-07
-- 아이디·닉네임 (명세 (2)-필수1, #107, button_action.md 9절 회원가입). Sign-up now takes both; login takes 아이디 or 이메일.
-- Both columns allow NULL so accounts already in a local DB survive this migration; POST /api/auth/signup always fills them.
-- 0010_users.sql is merged, so the new columns come in this file (공동작업규칙 D1 절).

-- Trimmed and lower-cased before saving: 3–30 of a-z 0-9 _ . - (front/src/utils/login.ts). No "@", so it never looks like an email.
ALTER TABLE users ADD COLUMN login_id TEXT
  CHECK (login_id IS NULL OR (length(login_id) BETWEEN 3 AND 30 AND login_id = lower(login_id)));

-- Trimmed; 2–10 characters, the same limit as the blog settings 별명 box (front/src/dummy/blog-settings.ts BLOG_INFO_MAX.nick).
ALTER TABLE users ADD COLUMN nickname TEXT
  CHECK (nickname IS NULL OR length(nickname) BETWEEN 2 AND 10);

-- SQLite cannot add a UNIQUE column, so uniqueness is a unique index (many NULLs are still allowed).
CREATE UNIQUE INDEX users_login_id ON users (login_id);
