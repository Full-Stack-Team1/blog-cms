// 글 휴지통의 날짜 규칙 (post-trash.ts). 약관 제9조: 지운 글은 30일 보관.

/** 휴지통에 두는 날 수. */
export const TRASH_DAYS = 30;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** When a post deleted at deletedAt is removed for good. */
export const purgeAtOf = (deletedAt: string) => new Date(new Date(deletedAt).getTime() + TRASH_DAYS * DAY_MS).toISOString();
/** Posts deleted before this moment are removed by the hourly job. */
export const purgeBefore = (nowIso: string) => new Date(new Date(nowIso).getTime() - TRASH_DAYS * DAY_MS).toISOString();
