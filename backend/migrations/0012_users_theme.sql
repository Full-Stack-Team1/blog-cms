-- Migration number: 0012 	 2026-12-07
-- 테마 (명세 (2)-필수1, #105, button_action.md 5절 "테마"). The 해·달 button saves it with PATCH /api/me { theme },
-- and the screen starts from GET /api/me's theme. 0010·0011 are merged, so the column comes in this file (공동작업규칙 D1 절).

-- The two values front/src/contexts/theme.tsx uses. Accounts already in a local DB get 'light'.
ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark'));
