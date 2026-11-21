// What the write screen shows until it is connected to the server (button_action.md sections 1-2).
/** The blog's categories; the server sends the real list. */
export const EDITOR_CATEGORIES = ["게시판"] as const;
/** Number of saved drafts on the save button. */
export const DRAFT_COUNT = 0;
/** Wrong words the spell check found. */
export const SPELL_ERRORS = 0;
/** Width attached photos are saved at (모바일 발행 설정 > 첨부 이미지 크기). */
export const ATTACH_WIDTH = 900;
/** Starting width and height in the image resize popup. */
export const RESIZE_START = { w: 400, h: 300 } as const;
