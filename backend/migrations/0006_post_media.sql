-- Migration number: 0006 	 2026-12-08
-- 글에 쓰인 사진 (button_action.md 1-3 "발행" 5번, 3-1, #136). 한 줄 = 글 하나가 본문에 쓰는 사진 하나.
-- 임시저장·발행·고치기 때마다 그 글의 줄을 본문 photo:<id> 목록으로 통째로 갈아끼운다. 같은 사진을 여러 글에 쓸 수 있어서
-- media.post_id(0005, 한 글만 가리킴) 대신 이 표를 쓴다. 0005는 병합돼 고치지 않는다.
-- 외래 키를 두지 않는다: 줄을 갈아끼우는 쓰기가 글 쓰기보다 먼저 같은 묶음에 들어가고(마지막 글 쓰기가 0줄이면 묶음 전체가
-- 되돌려짐), 새 임시저장 글은 그때 아직 posts에 없다. 임시저장 글을 영구 삭제할 때 같은 묶음에서 이 줄도 지운다.
-- 휴지통으로 보낸 글(deleted_at)의 줄은 남긴다(되살리면 사진도 그대로).
CREATE TABLE post_media (
  post_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  PRIMARY KEY (post_id, media_id)
) WITHOUT ROWID;
-- 사진 보기 권한(이 사진을 쓰는 글 찾기)과 정리 작업(어느 글에도 안 쓰인 사진 찾기).
CREATE INDEX post_media_media ON post_media (media_id, post_id);
