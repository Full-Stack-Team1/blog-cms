-- Migration number: 0007 	 2026-12-09
-- 관리자 잠금 (#190, #156 팀장님 결정 2026-12-08). 신고 조치로 관리자가 비공개로 바꾼 글은 1이다.
-- 작성자는 이 글을 공개로 바꿀 수 없다(고치기·일괄 변경 403). 비공개인 채로 고치기·카테고리 바꾸기·휴지통은 된다.
-- 켜기는 신고 조치(reports.ts), 풀기는 관리자 화면 작업 때. 기존 글은 0.
ALTER TABLE posts ADD COLUMN admin_locked INTEGER NOT NULL DEFAULT 0 CHECK (admin_locked IN (0, 1));
