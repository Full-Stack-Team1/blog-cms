// 블로그 첫 화면의 핫토픽 · 이달의 블로그 (button_action.md 8-2, 8-10, 8-11). Types only.
// Both are counted from public posts (no admin picks yet): anyone may read them, signed in or not.
import type { PublicUser } from "./feed";

/** One card of 핫토픽. photo is /api/media/<id> of the cover photo, or null. */
export interface HotTopicPost {
  id: string;
  title: string;
  excerpt: string;
  photo: string | null;
  author: PublicUser;
  publishedAt: string;
}

/**
 * GET /api/home/hot-topics → data: HotTopic[]. The topics (글 주제) with the most public posts of the last 30 days, 5 at most,
 * most posts first; each with up to 3 of those posts, ones with a photo first, then newest.
 */
export interface HotTopic {
  topic: string;
  posts: HotTopicPost[];
}

/** A recent public post's photo of a 이달의 블로그. */
export interface MonthlyPhoto {
  postId: string;
  url: string;
}

/** The cover of a 이달의 블로그 book: the blog's most popular public post of the month (♡, then that month's reads, then the newest). */
export interface MonthlyTopPost {
  id: string;
  title: string;
  excerpt: string;
  photo: string | null;
}

/**
 * GET /api/home/monthly-blogs?month=YYYY-MM (default: this month in Korea) → data: MonthlyBlog[]. The blogs an operator picked
 * for that month, in their order (#430, api/admin-monthly.ts); a month with no picks shows the blogs that published the most
 * public posts in it (Korean time), 8 at most. Months not like YYYY-MM are 400.
 */
export interface MonthlyBlog {
  userId: string;
  nickname: string | null;
  loginId: string | null;
  /** Saved blog name, or null (the screens show "<별명>님의 블로그"). */
  blogTitle: string | null;
  intro: string;
  /** All public posts of the blog. */
  postCount: number;
  /** Public posts published in the month. */
  monthPosts: number;
  /** Up to 3 newest public posts that have a cover photo. */
  photos: MonthlyPhoto[];
  /** null when the blog published nothing public in the month (an operator can pick such a blog). */
  topPost: MonthlyTopPost | null;
}
