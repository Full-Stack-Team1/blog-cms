// What the shelf and the notebook show of a blog: public posts only, also on my own blog.
import { CATEGORIES, ME, POSTS, type BlogPost } from "@/dummy/blog";
import { MONTHLY_INFO, type MonthlyCover } from "@/utils/server-data";
import { blogPosts, shownCategories } from "@/utils/blog-view";

const PHOTOS_MAX = 2;
const POSTS_MAX = 5;
/** 분류 tabs on the notebook's edge, besides 전체. */
const TABS_MAX = 7;
/** Book and index tab colours (monthly-library.css, .is-c0 to .is-c7). */
export const COLORS = 8;

const publicPosts = (id: string) => blogPosts(id, ME).filter((p) => p.visibility === "public");

/** The newest posts of a blog, or of one of its 분류. */
export const recentPosts = (id: string, category: string | null = null): BlogPost[] =>
  publicPosts(id).filter((p) => !category || p.category === category).slice(0, POSTS_MAX);

/** The 분류 of a blog that hold public posts, in the owner's order, with how many. */
export function categoryTabs(id: string): { name: string; count: number }[] {
  const posts = publicPosts(id);
  return shownCategories(CATEGORIES[id] ?? [], posts)
    .map((name) => ({ name, count: posts.filter((p) => p.category === name).length }))
    .filter((c) => c.count > 0)
    .slice(0, TABS_MAX);
}

/** Signed in to the server, the total is what it counted. */
export const postTotal = (id: string) => MONTHLY_INFO[id]?.postCount ?? publicPosts(id).length;

export function recentPhotos(id: string): { src: string; postId: string; title: string }[] {
  const photos = MONTHLY_INFO[id]?.photos.map((p) => ({ src: p.url, postId: p.postId, title: POSTS.find((x) => x.id === p.postId)?.title ?? "글" }))
    ?? publicPosts(id).flatMap((p) => p.photos.map((src) => ({ src, postId: p.id, title: p.title })));
  return photos.slice(0, PHOTOS_MAX);
}

/**
 * The cover of a blog's book: its most popular public post of the month (YYYY-MM), or null when it wrote none.
 * The server picks it; the stand-in posts follow the same rule: ♡, then reads, then the newest.
 */
export function coverPost(id: string, month: string): MonthlyCover | null {
  if (MONTHLY_INFO[id]) return MONTHLY_INFO[id].topPost;
  const [top] = publicPosts(id).filter((p) => p.at.startsWith(month)).sort((a, b) => b.likes - a.likes || b.reads - a.reads || b.at.localeCompare(a.at));
  return top ? { id: top.id, title: top.title, excerpt: top.body[0] ?? "", photo: top.photos[0] ?? null } : null;
}
