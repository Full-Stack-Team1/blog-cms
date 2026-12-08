-- 측정용 데이터(#157). __H__를 measure.mjs signup으로 만든 측정 사용자 id로 바꿔서 실행한다(README.md).
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10)
INSERT INTO categories (id, user_id, parent_id, name, position) SELECT 'cat' || i, '__H__', NULL, '카테고리' || i, i - 1 FROM n;
INSERT INTO category_trees (user_id) VALUES ('__H__');

-- 5000 published posts by H (4 of 5 public), plus 500 drafts.
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5500)
INSERT INTO posts (id, author_id, title, content, plain_text, status, visibility, category_id, published_at, created_at, updated_at)
SELECT 'hp' || i, '__H__',
  CASE WHEN i % 37 = 0 THEN '검색어 들어간 제목 ' || i ELSE '측정용 글 제목 ' || i END,
  '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"본문"}]}]}',
  '측정용 본문 ' || i || ' ' || substr('가나다라마바사아자차카타파하', 1 + i % 10, 4) || CASE WHEN i % 53 = 0 THEN ' 본문검색어' ELSE '' END,
  CASE WHEN i <= 5000 THEN 'PUBLISHED' ELSE 'DRAFT' END,
  CASE WHEN i % 5 = 0 THEN 'private' ELSE 'public' END,
  'cat' || (1 + i % 10),
  CASE WHEN i <= 5000 THEN strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || (i * 90) || ' minutes') END,
  strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || (i * 90) || ' minutes'),
  strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || (i * 90) || ' minutes')
FROM n;

-- 49 other bloggers × 100 published posts.
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 4900)
INSERT INTO posts (id, author_id, title, content, plain_text, status, visibility, published_at)
SELECT 'op' || i, 'other' || (i % 49), '다른 사람 글 ' || i, '{"type":"doc","content":[]}', '다른 본문 ' || i, 'PUBLISHED', 'public',
  strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || (i * 91) || ' minutes')
FROM n;

-- 3 tags per H post from 50 tags.
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5000), k(j) AS (SELECT 0 UNION ALL SELECT j + 1 FROM k WHERE j < 2)
INSERT INTO post_tags (post_id, tag) SELECT 'hp' || i, '태그' || ((i + j * 17) % 50) FROM n, k;

-- 3000 notifications for H.
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000)
INSERT INTO notifications (id, user_id, kind, actor_id, post_id, read, created_at)
SELECT 'nt' || i, '__H__', CASE i % 3 WHEN 0 THEN 'like' WHEN 1 THEN 'comment' ELSE 'neighbor' END, 'other' || (i % 49),
  CASE WHEN i % 3 = 2 THEN NULL ELSE 'hp' || (1 + i % 5000) END, i % 2,
  strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || (i * 60) || ' minutes')
FROM n;
