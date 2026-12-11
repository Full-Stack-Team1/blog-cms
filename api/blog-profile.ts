// 블로그 프로필: 블로그 이름·별명·소개 (명세 (2)-필수1 "프로필 수정", #108, button_action.md 8-5·8-6·8-15). Types only.
// The 별명 is the account's nickname (the same value GET /api/me answers), so changing it here changes it everywhere.

/**
 * GET /api/blogs/:userId → data (no sign-in needed).
 * `title` is the saved blog name, or "<닉네임>님의 블로그" when the owner never named the blog (null without a nickname too).
 * image (프로필 사진, 8-5's "avatar"), cover, icon and favicon are photo ids (draw them with /api/media/<id>) or null (#376).
 * Other 8-5 boxes (neighborCount, views, defaultView) are added to this answer by their own work later.
 */
export interface BlogProfile {
  userId: string;
  title: string | null;
  nickname: string | null;
  intro: string;
  image: string | null;
  cover: string | null;
  icon: string | null;
  favicon: string | null;
}

/**
 * GET /api/blog and PATCH /api/blog → data (my own profile; `revision` comes next to data for If-Match).
 * `titleSaved` is false while `title` is still the "<닉네임>님의 블로그" default, so the edit box can start empty
 * instead of saving the default as a fixed name.
 */
export interface MyBlogProfile extends BlogProfile {
  titleSaved: boolean;
}

/**
 * PATCH /api/blog body: only the boxes sent change (at least one). Needs Idempotency-Key and If-Match.
 * The server trims each box. title 1–25자, nickname 2–10자, intro 0–200자 (emoji count as one).
 * image·cover·icon·favicon: the id of a photo I uploaded (POST /api/media/images), or null to take it off (#376).
 */
export interface BlogProfilePatch {
  title?: string;
  nickname?: string;
  intro?: string;
  image?: string | null;
  cover?: string | null;
  icon?: string | null;
  favicon?: string | null;
}
