-- Migration number: 0031 	 2026-12-10
-- 공개 글을 발행 순으로 읽는 쿼리의 인덱스 (명세 (3)-필수1 "인덱스 최적화·개선 전후 응답 시간 비교").
-- posts 표는 정민성 담당(0002)이라 열·쿼리는 그대로 두고 인덱스만 더한다(0024와 같은 방식).
--
-- 블로그 첫 화면의 새 글(GET /api/feed), 핫토픽(GET /api/home/hot-topics), 이달의 블로그(GET /api/home/monthly-blogs)는
-- 블로그를 가리지 않고 "status = 'PUBLISHED' AND visibility = 'public' AND deleted_at IS NULL"로 거른 뒤
-- published_at으로 정렬하거나 기간을 자른다. 지금 인덱스는 모두 author_id가 맨 앞이라 쓸 수 없어서
--   1) 새 글은 표 전체를 읽고 따로 정렬했고(SCAN p, USE TEMP B-TREE FOR ORDER BY),
--   2) 핫토픽·이달의 블로그는 기간에 상관없이 모든 글을 읽었다.
--
-- 부분 인덱스(WHERE)로 공개 글만 담는다. (status, visibility, deleted_at, ...) 같은 보통 인덱스로 만들면
-- 한 블로그의 공개 글 수·사진(이달의 블로그), 사진 읽기 권한(media.ts)처럼 author_id·id로 찾던 쿼리까지
-- 이 인덱스를 골라 공개 글 전체를 읽게 된다(로컬 3만 개에서 이달의 블로그 51ms → 185ms로 확인).
-- 부분 인덱스는 같은 = 조건 열이 없어서 그런 쿼리는 지금처럼 0024 인덱스·기본 키를 쓴다.
-- 쿼리의 WHERE에 세 조건이 글자 그대로 있어야 쓰인다(feed.ts·home.ts·search.ts의 조건과 같음).
CREATE INDEX posts_public_published ON posts (published_at, id)
  WHERE status = 'PUBLISHED' AND visibility = 'public' AND deleted_at IS NULL;

-- 예약 발행(#318)의 5분마다 작업: 예약 시각이 지난 임시저장 글. 예약된 글만 담아서 매번 표 전체를 읽지 않는다.
CREATE INDEX posts_scheduled_publish ON posts (publish_at, id)
  WHERE status = 'DRAFT' AND publish_at IS NOT NULL;
