-- Migration number: 0047 	 2026-12-20
-- 문장 의견 신고 (#622). reports(0023)의 target_type CHECK에는 문장 의견이 없고 표를 다시 만들지 않으므로,
-- 의견 신고는 target_type = 'comment'에 이 열을 1로 저장한다. target_id는 post_opinions(0046)의 id다.
ALTER TABLE reports ADD COLUMN is_opinion INTEGER NOT NULL DEFAULT 0 CHECK (is_opinion IN (0, 1));
