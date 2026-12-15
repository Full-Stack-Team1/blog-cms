// Addresses of the blog screens (/blog/...). The blog feed is the site's first page (사용자 2026-11-20).
import { ME } from "@/dummy/blog";

export type BlogRoute =
  | { screen: "feed" } | { screen: "explore" } | { screen: "notice" } | { screen: "messages" } | { screen: "monthly" } | { screen: "bookmarks" }
  | { screen: "blog"; owner: string; category: string | null }
  | { screen: "post"; id: string }
  | { screen: "guestbook"; owner: string }
  | { screen: "issue"; id: string | null }
  | { screen: "support"; id: string | null }
  | { screen: "edit" } | { screen: "neighbors" } | { screen: "stats" } | { screen: "statsDetail" } | { screen: "comments" }
  | { screen: "manage"; page: ManagePage }
  | { screen: "settings"; page: SettingPage };

const BASE = "/blog";
/**
 * 글 id → 슬러그 (명세 (3)-필수2). 서버가 준 글(목록·피드·검색·글 하나·관리 목록)의 slug를 server-data가 여기에 적어 두고,
 * blogHref.post는 아는 글이면 /blog/p/<슬러그>(제목 + id 앞 8자)로, 모르면 /blog/p/<id>로 잇는다. 두 주소 모두 같은 글을 연다.
 */
const POST_SLUGS = new Map<string, string>();
const SLUG_IDS = new Map<string, string>();
export function rememberSlug(id: string, slug: string | null | undefined): void {
  if (!slug) return;
  POST_SLUGS.set(id, slug);
  SLUG_IDS.set(slug, id);
}
/** The post id of a slug the screen already knows (so /blog/p/<slug> opens without asking the server); undefined otherwise. */
export const idOfKnownSlug = (slug: string) => SLUG_IDS.get(slug);
/** The post id of a /blog/p/<key> address: a known slug's id, else the key itself (an id). */
export const postIdOfKey = (key: string) => idOfKnownSlug(key) ?? key;
/** The address word of a post: its slug once known, else its id. */
export const postKeyOf = (id: string) => POST_SLUGS.get(id) ?? id;
/** Id of the comment area on the post page. */
export const COMMENTS_ID = "comments";
const SUB = ["edit", "neighbors", "stats", "comments"] as const;
/** Pages of 블로그 관리 (/blog/manage/...), the same paths as Tistory 관리 (measured 2026-11-20). "" is 블로그관리 홈.
 * 스킨 변경 · 스킨 편집 · 메뉴바/구독 설정 are left out (user 2026-11-20). */
export const MANAGE_PAGES = [
  "", "posts", "posts/trash", "pages", "category", "notices", "templates", "setting/contents",
  "comments", "comments/trash", "guestbook", "guestbook/trash", "setting/comments",
  "statistics/blog", "statistics/referrer",
  "design/sidebar", "design/menu", "design/mobile",
  "plugins", "link/my", "setting/blog", "teamblog",
] as const;
export type ManagePage = (typeof MANAGE_PAGES)[number];
/** Pages of 설정 (/blog/me/settings/...), laid out like the Naver blog admin (user 2026-11-21). "" is 블로그 정보. */
export const SETTING_PAGES = [
  "", "font", "reset", "share", "block", "blocked", "comment-auth",
  "neighbors-mine", "neighbors-me", "mutual", "home-edit",
] as const;
export type SettingPage = (typeof SETTING_PAGES)[number];

export function parseBlogPath(slug: string[], category: string | null = null): BlogRoute {
  const [a, b, c] = slug;
  if (!a) return { screen: "feed" };
  if ((a === "explore" || a === "notice" || a === "messages" || a === "monthly" || a === "bookmarks") && !b) return { screen: a };
  // blog's issue (#433): the list, or one post.
  if (a === "issue" && !c) return { screen: "issue", id: b ?? null };
  // 문의하기 (#435): my questions, or one conversation.
  if (a === "support" && !c) return { screen: "support", id: b ?? null };
  if (a === "me" && !b) return { screen: "blog", owner: ME, category };
  if (a === "me" && b === "guestbook" && !c) return { screen: "guestbook", owner: ME };
  if (a === "u" && b && c === "guestbook" && slug.length === 3) return { screen: "guestbook", owner: b };
  if (a === "me" && (SUB as readonly string[]).includes(b) && !c) return { screen: b as (typeof SUB)[number] };
  if (a === "me" && b === "stats" && c === "detail" && slug.length === 3) return { screen: "statsDetail" };
  if (a === "me" && b === "settings" && slug.length <= 3 && (SETTING_PAGES as readonly string[]).includes(c ?? "")) return { screen: "settings", page: (c ?? "") as SettingPage };
  if (a === "manage") {
    const page = slug.slice(1).join("/");
    if ((MANAGE_PAGES as readonly string[]).includes(page)) return { screen: "manage", page: page as ManagePage };
  }
  if (a === "u" && b && !c) return { screen: "blog", owner: b, category };
  if (a === "p" && b && !c) return { screen: "post", id: b };
  return { screen: "feed" };
}

export const blogHref = {
  feed: BASE,
  explore: `${BASE}/explore`,
  notice: `${BASE}/notice`,
  /** 1:1 메시지 list (the phone 종이비행기 tab; docs/dm-chat-design.md). */
  messages: `${BASE}/messages`,
  monthly: `${BASE}/monthly`,
  /** blog's issue (#433): no id is the list. */
  issue: (id?: string) => `${BASE}/issue${id ? `/${encodeURIComponent(id)}` : ""}`,
  /** 문의하기 (#435): no id is my list. */
  support: (id?: string) => `${BASE}/support${id ? `/${encodeURIComponent(id)}` : ""}`,
  /** My bookmarked posts (☰ 북마크). */
  bookmarks: `${BASE}/bookmarks`,
  write: `${BASE}/write`,
  blog: (owner: string, category?: string | null) => `${BASE}/${owner === ME ? "me" : `u/${owner}`}${category ? `?category=${encodeURIComponent(category)}` : ""}`,
  post: (id: string) => `${BASE}/p/${encodeURIComponent(postKeyOf(id))}`,
  /** One blog's 방명록 (/blog/me/guestbook, /blog/u/:id/guestbook). */
  guestbook: (owner: string) => `${BASE}/${owner === ME ? "me" : `u/${owner}`}/guestbook`,
  /** The post scrolled down to its comments (wide screens open comments there, not in a sheet). */
  postComments: (id: string) => `${BASE}/p/${encodeURIComponent(postKeyOf(id))}#${COMMENTS_ID}`,
  edit: `${BASE}/me/edit`,
  neighbors: `${BASE}/me/neighbors`,
  stats: `${BASE}/me/stats`,
  /** The tabbed stats (일간현황 · 방문분석 · 사용자분석 · 순위); wide screens open it from the dashboard. */
  statsDetail: `${BASE}/me/stats/detail`,
  /** 설정 pages; no argument is 블로그 정보. */
  settings: (page: SettingPage = "") => `${BASE}/me/settings${page ? `/${page}` : ""}`,
  /** 블로그 관리 pages; no argument is 블로그관리 홈. */
  manage: (page: ManagePage = "") => `${BASE}/manage${page ? `/${page}` : ""}`,
  comments: `${BASE}/me/comments`,
  /** 운영자 모드 (admin accounts only, utils/operator.ts; docs/operator-design.md). */
  operator: "/moderator",
  /** Sign-in screen (e-mail and password, Google); outside /blog so it opens without the blog's bars. */
  login: "/login",
  /** Slides shown once right after sign-up. */
  onboarding: "/onboarding",
  /** 이용약관 and 개인정보 처리방침, linked from the sign-up agreement and the footer. */
  terms: "/terms",
  privacy: "/privacy",
};
