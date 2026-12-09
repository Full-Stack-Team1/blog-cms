-- Migration number: 0005 	 2026-12-07
-- 사진·동영상·파일 (button_action.md 0-2 media, 3-1, #125). The file itself is in R2 (env.MEDIA) at storage_key.
-- A photo is uploaded before its post is saved, so post_id starts NULL; binding photos to a post is a later issue.
-- owner_id is a users id and post_id a posts id, but no foreign keys: a NULL post_id is normal, and the clean-up job
-- (feat/backend-media-cleanup) removes rows whose post never came.
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  post_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('IMAGE', 'VIDEO', 'FILE')),
  mime TEXT NOT NULL,                                -- from the file's first bytes, not from the browser
  bytes INTEGER NOT NULL CHECK (bytes > 0),          -- as stored (metadata cut out)
  file_name TEXT NOT NULL CHECK (length(file_name) BETWEEN 1 AND 180),  -- the name the user picked
  storage_key TEXT NOT NULL UNIQUE,                  -- editor-media/<owner_id>/<uuid>-<cleaned name>
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  edited_from TEXT,                                  -- 3-2: the photo this one was edited from
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX media_owner_post ON media (owner_id, post_id);
