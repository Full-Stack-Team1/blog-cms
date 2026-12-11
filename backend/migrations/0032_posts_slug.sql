-- Migration number: 0032 	 2026-12-10
-- 글 주소 슬러그 (#338, 명세 (3)-필수2 "SEO: 슬러그, 메타 태그, sitemap"). posts.slug 칸과 겹침 금지 인덱스(posts_slug)는 0002에 이미 있다.
-- 슬러그 = 제목(소문자, 띄어쓰기·탭·줄바꿈·_는 -, 주소에 못 쓰는 기호는 뺌, 50자까지) + '-' + 글 id 앞 8자. 예) 첫-여행-후기-3f9a2c1b
-- id 앞 8자를 붙여서 제목이 같아도 겹치지 않는다. 처음 발행할 때 한 번 정하고, 제목을 고쳐도 바꾸지 않는다(이미 퍼진 주소가 깨지지 않게).
-- 발행은 POST /publish와 예약 발행 5분 작업(#318) 두 길이라, 코드 대신 트리거로 두 길 모두에 붙인다. 표 모양은 바꾸지 않는다.

-- 이미 발행한 글
UPDATE posts SET slug = coalesce(nullif(trim(substr(trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(trim(title)), '/', ''), '?', ''), '#', ''), '%', ''), '&', ''), '"', ''), '''', ''), '<', ''), '>', ''), '\', ''), '.', ''), ',', ''), '!', ''), ':', ''), ';', ''), '(', ''), ')', ''), '[', ''), ']', ''), '{', ''), '}', ''), '|', ''), '^', ''), '`', ''), '+', ''), '=', ''), '*', ''), '~', ''), '@', ''), '$', ''), ' ', '-'), char(9), '-'), char(10), '-'), char(13), '-'), '_', '-'), '--', '-'), '--', '-'), '--', '-'), '-'), 1, 50), '-'), '') || '-', '') || substr(id, 1, 8)
  WHERE status = 'PUBLISHED' AND slug IS NULL;

-- 앞으로 발행하는 글
CREATE TRIGGER posts_slug_on_publish AFTER UPDATE OF status ON posts
  WHEN NEW.status = 'PUBLISHED' AND NEW.slug IS NULL
BEGIN
  UPDATE posts SET slug = coalesce(nullif(trim(substr(trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(trim(NEW.title)), '/', ''), '?', ''), '#', ''), '%', ''), '&', ''), '"', ''), '''', ''), '<', ''), '>', ''), '\', ''), '.', ''), ',', ''), '!', ''), ':', ''), ';', ''), '(', ''), ')', ''), '[', ''), ']', ''), '{', ''), '}', ''), '|', ''), '^', ''), '`', ''), '+', ''), '=', ''), '*', ''), '~', ''), '@', ''), '$', ''), ' ', '-'), char(9), '-'), char(10), '-'), char(13), '-'), '_', '-'), '--', '-'), '--', '-'), '--', '-'), '-'), 1, 50), '-'), '') || '-', '') || substr(NEW.id, 1, 8)
    WHERE id = NEW.id;
END;
