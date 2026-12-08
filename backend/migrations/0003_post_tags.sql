-- Migration number: 0003 	 2026-12-03
-- 글 태그 (button_action.md 0-2, 1-3). 한 줄 = 글 하나의 태그 하나. 발행·수정할 때 그 글의 태그를 통째로 갈아끼운다.
-- posts(0002)와 같은 정민성 번호대라 외래 키를 둔다. 임시저장 글을 완전 삭제하면 태그도 함께 지워진다.
CREATE TABLE post_tags (
  post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 30),
  PRIMARY KEY (post_id, tag)
);
-- 태그별 글 찾기와 태그 목록 집계.
CREATE INDEX post_tags_tag ON post_tags (tag, post_id);
