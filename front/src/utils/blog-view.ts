// Pure rules for the blog screens: who sees which post, feed order, time labels. No React, so tests can call them.
import { COMMENTS, MY_NEIGHBORS, POSTS, type BlogComment, type BlogPost } from "@/dummy/blog";
import { reportKey } from "./blog-report";

/** Posts on `owner`'s blog as `viewer` sees them: the owner sees every post, others only 공개 posts. Newest first. */
export function blogPosts(owner: string, viewer: string, category: string | null = null, posts = POSTS): BlogPost[] {
  return posts
    .filter((p) => p.userId === owner && (viewer === owner || p.visibility === "public") && (!category || p.category === category))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export type FeedItem = { post: BlogPost; recommended: boolean };

/** 홈 feed: other people's 공개 posts, newest first. Posts from blogs I have not added are marked 추천. */
export function feedItems(viewer: string, hidden: ReadonlySet<string> = new Set(), neighbors = MY_NEIGHBORS, posts = POSTS): FeedItem[] {
  const added = new Set(neighbors.map((n) => n.userId));
  return posts
    .filter((p) => p.userId !== viewer && p.visibility === "public" && !hidden.has(p.id) && !hidden.has(`blog:${p.userId}`))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((post) => ({ post, recommended: !added.has(post.userId) }));
}

/** A post I reported is gone for me everywhere: lists, counts, search and its own address (user 2026-11-24). Use as `.filter(notReported(b.reported))`. */
export const notReported = (reported: ReadonlySet<string>) => (p: BlogPost | undefined): p is BlogPost => !!p && !reported.has(reportKey({ kind: "post", id: p.id }));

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
export const dotDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
};
export const dotDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${dotDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
/** "2026-11-13 15:46", the date format of the 관리 lists (Tistory). */
export const dashDateTime = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
