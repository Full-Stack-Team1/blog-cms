-- Migration number: 0008 	 2026-12-09
-- 정민성 번호대의 남은 표 변경을 한 파일에 묶는다(팀장님 결정 2026-12-09, AGENTS.md 4절). ADD COLUMN만 쓴다:
-- posts를 다시 만들면 post_tags가 ON DELETE CASCADE로 지워지고, 0024 인덱스도 다시 만들어야 한다.

-- 보호 글 (#254, button_action.md 8-1): DB의 visibility는 'private' 그대로 두고 bcrypt 해시가 있으면 보호 글이다.
-- API에서만 "protected"로 주고받는다. 비밀번호 확인을 빠뜨린 쿼리가 있어도 비공개라 본문이 새지 않는다. NULL = 보호 아님.
ALTER TABLE posts ADD COLUMN password_hash TEXT CHECK (password_hash IS NULL OR password_hash LIKE '$2_$%');

-- 글 종류 (남은 작업 3번 공지·페이지·서식, 8-13). 기존 글은 모두 'post'. 이 PR은 열만 만들고 쓰지 않는다.
ALTER TABLE posts ADD COLUMN kind TEXT NOT NULL DEFAULT 'post' CHECK (kind IN ('post', 'page', 'template'));

-- 버려진 사진·파일 정리 (#201): 예약 작업이 "글에 안 쓰이게 된 것을 처음 본 때"를 적는다. NULL = 쓰이는 중이거나 아직 못 봄.
ALTER TABLE media ADD COLUMN unused_since TEXT;
