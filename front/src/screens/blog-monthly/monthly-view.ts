// What the shelf and the notebook show of a blog: public posts only, also on my own blog.
import { ME, POSTS, type BlogPost } from "@/dummy/blog";
import { MONTHLY_INFO, type MonthlyCover } from "@/utils/server-data";
import { blogPosts } from "@/utils/blog-view";

const PHOTOS_MAX = 2;
const POSTS_MAX = 5;
/** Book and index tab colours (monthly-library.css, .is-c0 to .is-c7). A blog keeps its colour in both places. */
export const COLORS = 8;

const publicPosts = (id: string) => blogPosts(id, ME).filter((p) => p.visibility === "public");

export const recentPosts = (id: string): BlogPost[] => publicPosts(id).slice(0, POSTS_MAX);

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

/** A blog's name without the part every new blog gets, for places one or two words fit. */
export const shortName = (title: string) => title.replace(/님의 블로그$/, "");
