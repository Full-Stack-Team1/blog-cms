// 핫토픽 · 이달의 블로그 inputs and answers (button_action.md 8-10, 8-11). No Workers imports, so it is unit-tested.
import type { HotTopic, MonthlyBlog } from "@api/home";
import { ApiError } from "../http/errors";

export const HOT_TOPIC_DAYS = 30;
export const HOT_TOPIC_MAX = 5;
export const HOT_TOPIC_POSTS = 4;
export const MONTHLY_MAX = 8;
export const MONTHLY_PHOTOS = 3;
export const EXCERPT = 150;
const KST_MS = 9 * 60 * 60 * 1000;

/** The month asked for (?month=YYYY-MM), or this month in Korea. */
export function parseMonth(value: unknown, now = new Date()): string {
  if (value === undefined || value === "") return new Date(now.getTime() + KST_MS).toISOString().slice(0, 7);
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new ApiError(400, "VALIDATION_FAILED", "month는 YYYY-MM 모양으로 보내 주세요.");
  return value;
}

/** [from, to) of a Korean month as the UTC text published_at is stored in. */
export function monthRangeUtc(month: string): [string, string] {
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - KST_MS).toISOString();
  const to = new Date(Date.UTC(y, m, 1) - KST_MS).toISOString();
  return [from, to];
}

/** published_at from which a post counts for 핫토픽. */
export const hotTopicSince = (now = new Date()) => new Date(now.getTime() - HOT_TOPIC_DAYS * 24 * 60 * 60 * 1000).toISOString();

export interface HotRow {
  topic: string;
  id: string;
  title: string;
  excerpt: string;
  cover: string | null;
  author_id: string;
  nickname: string | null;
  login_id: string | null;
  published_at: string;
}

/** Rows already in topic order then card order → topics with their cards. */
/** The posts a cached 핫토픽 shows, to check before answering that they are still public (home.ts stillOpen). */
export const hotTopicPostIds = (topics: HotTopic[]) => topics.flatMap((t) => t.posts.map((p) => p.id));

/** 핫토픽 without the posts that are no longer public (made private, deleted, locked); a topic left with none goes. */
export function keepOpenHotTopics(topics: HotTopic[], open: ReadonlySet<string>): HotTopic[] {
  return topics.map((t) => ({ ...t, posts: t.posts.filter((p) => open.has(p.id)) })).filter((t) => t.posts.length > 0);
}

/** The posts whose photos a cached 이달의 블로그 shows. */
export const monthlyPostIds = (blogs: MonthlyBlog[]) => blogs.flatMap((b) => [...b.photos.map((p) => p.postId), ...(b.topPost ? [b.topPost.id] : [])]);

/** 이달의 블로그 without the photos and cover posts of posts that are no longer public. The counts stay as cached. */
export function keepOpenMonthly(blogs: MonthlyBlog[], open: ReadonlySet<string>): MonthlyBlog[] {
  return blogs.map((b) => ({ ...b, photos: b.photos.filter((p) => open.has(p.postId)), topPost: b.topPost && open.has(b.topPost.id) ? b.topPost : null }));
}

export function toHotTopics(rows: HotRow[]): HotTopic[] {
  const out: HotTopic[] = [];
  for (const r of rows) {
    let t = out.at(-1);
    if (!t || t.topic !== r.topic) out.push((t = { topic: r.topic, posts: [] }));
    t.posts.push({
      id: r.id,
      title: r.title,
      excerpt: r.excerpt,
      photo: r.cover ? `/api/media/${r.cover}` : null,
      author: { id: r.author_id, nickname: r.nickname, loginId: r.login_id },
      publishedAt: r.published_at,
    });
  }
  return out;
}

export interface MonthlyRow {
  user_id: string;
  nickname: string | null;
  login_id: string | null;
  title: string | null;
  intro: string | null;
  post_count: number;
  month_posts: number;
}
export interface PhotoRow {
  author_id: string;
  id: string;
  cover: string;
}

export interface TopPostRow {
  author_id: string;
  id: string;
  title: string;
  excerpt: string;
  cover: string | null;
}

export function toMonthlyBlogs(rows: MonthlyRow[], photos: PhotoRow[], tops: TopPostRow[]): MonthlyBlog[] {
  const topOf = new Map(tops.map((t) => [t.author_id, { id: t.id, title: t.title, excerpt: t.excerpt, photo: t.cover ? `/api/media/${t.cover}` : null }]));
  return rows.map((r) => ({
    userId: r.user_id,
    nickname: r.nickname,
    loginId: r.login_id,
    blogTitle: r.title,
    intro: r.intro ?? "",
    postCount: r.post_count,
    monthPosts: r.month_posts,
    photos: photos.filter((p) => p.author_id === r.user_id).slice(0, MONTHLY_PHOTOS).map((p) => ({ postId: p.id, url: `/api/media/${p.cover}` })),
    topPost: topOf.get(r.user_id) ?? null,
  }));
}
