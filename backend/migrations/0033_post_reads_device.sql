-- Migration number: 0033 	 2026-12-11
-- 방문 통계 디바이스 (button_action.md 8-13 방문 통계의 "디바이스" 칸, 팀장 2026-12-11): PC or 모바일 of each read, from the
-- reader's User-Agent. NULL for reads before this column and when the browser sent none. Added with ALTER TABLE so
-- post_reads is not rebuilt (공동작업규칙 D1 절). It is after 0028 (post_reads) so a new database makes the table first; 0016·0017 are 스팸 필터(#375)·프로필 사진(#376).
ALTER TABLE post_reads ADD COLUMN device TEXT CHECK (device IS NULL OR device IN ('pc', 'mobile'));
