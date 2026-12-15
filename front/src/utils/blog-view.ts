// Pure rules for the blog screens: who sees which post, feed order, time labels. No React, so tests can call them.
import { COMMENTS, MY_NEIGHBORS, POSTS, type BlogComment, type BlogPost } from "@/dummy/blog";
import { NO_CATEGORY } from "@/hooks/use-post-editor";

/** Posts on `owner`'s blog as `viewer` sees them: the owner sees every post, others only 공개 posts. Newest first. */
export function blogPosts(owner: string, viewer: string, category: string | null = null, posts = POSTS): BlogPost[] {
  return posts
    .filter((p) => p.userId === owner && (viewer === owner || p.visibility === "public") && (!category || p.category === category))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** The rows of a blog's 분류 list: its categories, then 카테고리 없음 when some shown post has none (so the counts add up to 전체보기). */
export const shownCategories = (names: string[], posts: BlogPost[]): string[] =>
  posts.some((p) => p.category === NO_CATEGORY) && !names.includes(NO_CATEGORY) ? [...names, NO_CATEGORY] : names;

export type FeedItem = { post: BlogPost; recommended: boolean };

/** 홈 feed: other people's 공개 posts, newest first. Posts from blogs I have not added are marked 추천. */
export function feedItems(viewer: string, hidden: ReadonlySet<string> = new Set(), neighbors = MY_NEIGHBORS, posts = POSTS): FeedItem[] {
  const added = new Set(neighbors.map((n) => n.userId));
  return posts
    .filter((p) => p.userId !== viewer && p.visibility === "public" && !hidden.has(p.id) && !hidden.has(`blog:${p.userId}`))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((post) => ({ post, recommended: !added.has(post.userId) }));
}

/** A post anyone may open by address: 비공개 posts only for their author. */
export function canRead(post: BlogPost | undefined, viewer: string): post is BlogPost {
  return !!post && (post.visibility === "public" || post.userId === viewer);
}

export const commentsOf = (postId: string, extra: BlogComment[] = [], all = COMMENTS) => [...all, ...extra].filter((c) => c.postId === postId);
export const commentCount = (list: BlogComment[]) => list.reduce((n, c) => n + 1 + c.replies.length, 0);

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** "방금 전", "N분 전", "N시간 전" within a day, then "2026. 11. 17." like the blog app. */
export function relTime(iso: string, now = Date.now()): string {
  const diff = now - new Date(iso).getTime();
  if (diff < MINUTE) return "방금 전";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}분 전`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}시간 전`;
  return dotDate(iso);
}
/**
 * 관리 > 블로그 설정 "표시 시간" (PATCH /api/blog/settings { timezone }): the time zone every date and time on my screens is
 * shown in. undefined (not signed in, or never read) is this computer's own zone (유저 시나리오 B 블로그 설정 문제 1).
 */
let displayZone: string | undefined;
export function setDisplayTimeZone(zone: string | undefined) {
  try {
    displayZone = zone ? new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone : undefined;
  } catch {
    displayZone = undefined;
  }
}
/** Year, month, day, hour and minute of a moment in the display zone. */
function parts(iso: string) {
  const d = new Date(iso);
  if (!displayZone) return { y: d.getFullYear(), m: d.getMonth() + 1, day: d.getDate(), h: d.getHours(), min: d.getMinutes() };
  const f = new Intl.DateTimeFormat("en-US", { timeZone: displayZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
  const n = (type: string) => Number(f.formatToParts(d).find((p) => p.type === type)?.value ?? 0);
  return { y: n("year"), m: n("month"), day: n("day"), h: n("hour"), min: n("minute") };
}
const p2 = (n: number) => String(n).padStart(2, "0");
export const dotDate = (iso: string) => {
  const { y, m, day } = parts(iso);
  return `${y}. ${m}. ${day}.`;
};
export const dotDateTime = (iso: string) => {
  const { h, min } = parts(iso);
  return `${dotDate(iso)} ${p2(h)}:${p2(min)}`;
};
/** "2026-11-13 15:46", the date format of the 관리 lists (Tistory). */
export const dashDateTime = (iso: string) => {
  const { y, m, day, h, min } = parts(iso);
  return `${y}-${p2(m)}-${p2(day)} ${p2(h)}:${p2(min)}`;
};

/** 첨부파일 크기: 1.2MB, 340KB, 12B. */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${bytes}B`;
}
