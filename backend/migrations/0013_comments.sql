-- Migration number: 0013 	 2026-12-08
-- 댓글·답글 (명세 (2)-필수2, button_action.md 8-3, #140). A reply has parent_id = the first comment it hangs under:
-- replies are one level deep, and a reply to a reply is saved under that reply's first comment.
-- post_id is a posts id (0002) and user_id a users id (0010), but no foreign keys: tables of different number ranges do
-- not reference each other (공동작업규칙 D1 절, like 0005 media). parent_id has none either: deleting only records
-- deleted_at, so a parent row never goes away while its replies stay.
CREATE TABLE comments (
  -- crypto.randomUUID(); the same [A-Za-z0-9_-]{1,64} shape the API accepts as a comment id.
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  parent_id TEXT CHECK (parent_id IS NULL OR parent_id <> id),
  -- Trimmed before saving. length() counts characters, as the API does ([...text].length), so an emoji is 1.
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 3000),
  -- Same text format as posts, so the list cursor (created_at, id) compares in text order.
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- Deleting keeps the row and its text for the comment trash and restore (8-13); deleted_by is who deleted it
  -- (the writer, the post's owner or an admin).
  deleted_at TEXT,
  deleted_by TEXT,
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
-- First comments (parent_id IS NULL) and the replies of a page (parent_id IN (...)) of one post, both in
-- (created_at, id) order.
CREATE INDEX comments_post_parent_created ON comments (post_id, parent_id, created_at, id);
