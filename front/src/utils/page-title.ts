// Name of each blog screen for the browser tab title (hooks/use-page-title.ts). Names follow the menus on screen.
// A post shows its own title, but someone else's 비공개 post never shows it (same rule as the post page, canRead).
import { ME, POSTS, USERS } from "@/dummy/blog";
import { canRead } from "@/utils/blog-view";
import type { BlogRoute } from "@/utils/blog-routes";

/** Title when the post is missing or may not be read. */
export const POST_FALLBACK = "글 보기";
/** Title when the blog owner is unknown. */
const BLOG_FALLBACK = "블로그";

const NAMES = {
  feed: "블로그 홈", explore: "주제별 보기", notice: "알림", monthly: "이달의 블로그", bookmarks: "북마크",
  edit: "홈편집", neighbors: "이웃목록", stats: "통계", statsDetail: "통계", comments: "내 댓글",
  manage: "블로그 관리", settings: "설정",
} as const;

/** Tab title of a /blog screen. `meName` is the signed-in name ("○○님의 블로그", as in useUser). */
export function pageTitle(route: BlogRoute, meName: string, posts = POSTS): string {
  switch (route.screen) {
    case "blog": {
      const name = route.owner === ME ? `${meName}님의 블로그` : USERS[route.owner]?.blogTitle ?? BLOG_FALLBACK;
      return route.category ? `${route.category} - ${name}` : name;
    }
    case "post": {
      const post = posts.find((p) => p.id === route.id);
      return canRead(post, ME) ? post.title : POST_FALLBACK;
    }
    default:
      return NAMES[route.screen];
  }
}
