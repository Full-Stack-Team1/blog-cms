-- Migration number: 0024 	 2026-12-08
-- 글 목록 인덱스 다시 만들기 (#157, 명세 (3)-필수1 "인덱스 최적화·개선 전후 응답 시간 비교").
-- posts 표는 정민성 담당(0002)이라 열·쿼리는 그대로 두고 인덱스만 바꾼다(0002 파일은 고치지 않는다).
--
-- 지금 목록 쿼리는 모두 "author_id = ? AND status = ? AND deleted_at IS NULL"로 거르고
-- "published_at(또는 updated_at), id" 순서로 정렬한다. 0002의 두 인덱스는 deleted_at과 id가 없어서
--   1) 정렬 끝의 id 때문에 같은 블로그 글을 매번 다시 정렬했고(USE TEMP B-TREE FOR LAST TERM OF ORDER BY),
--   2) 개수 세기(글 관리·임시저장)는 글마다 표를 다시 읽어 deleted_at을 확인했다.
-- deleted_at을 거르는 열로, id를 정렬 끝 열로 넣으면 정렬이 없어지고 개수 세기는 인덱스만 읽는다.
-- 지운 글(deleted_at IS NOT NULL)도 같은 인덱스에 남아서 나중에 휴지통 목록(8-13)에도 쓸 수 있다.

-- 블로그 글 목록(8-5)·글 관리 목록(8-13): 발행 순, 커서 (published_at, id)
DROP INDEX IF EXISTS posts_author_status_published;
CREATE INDEX posts_author_status_deleted_published ON posts (author_id, status, deleted_at, published_at, id);

-- 임시저장 목록·개수(8-4), 글 관리 개수: 수정 순, 커서 (updated_at, id)
DROP INDEX IF EXISTS posts_author_status_updated;
CREATE INDEX posts_author_status_deleted_updated ON posts (author_id, status, deleted_at, updated_at, id);
