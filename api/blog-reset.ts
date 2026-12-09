// 블로그 초기화 (button_action.md 8-15 사생활 보호). Types only.

/** POST /api/blog/reset (Idempotency-Key, signed in) body: the words the user types to confirm; anything else is 400. */
export interface BlogResetBody {
  confirm: "블로그 초기화";
}

/**
 * POST /api/blog/reset → data: how much was removed. My posts (drafts and trash too) with their tags, photo links, comments,
 * ♡·북마크·읽음 rows and notifications, every photo·video·file I uploaded (D1 rows and R2 files), my categories and my blog
 * settings (back to the starting values). My account, nickname, blog name and intro stay. It cannot be undone.
 */
export interface BlogResetResult {
  posts: number;
  media: number;
  comments: number;
  categories: number;
}
