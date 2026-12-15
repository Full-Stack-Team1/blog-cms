// Name of each blog screen for the browser tab title (hooks/use-page-title.ts). Names follow the menus on screen.
// A post shows its own title, but someone else's 비공개 post never shows it (same rule as the post page, canRead).
// 블로그 관리 and 설정 pages are typed by ManagePage / SettingPage (utils/blog-routes.ts), so a new page there needs a name here.
import { ME, POSTS, USERS } from "@/dummy/blog";
import { canRead } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { postIdOfKey, type BlogRoute, type ManagePage, type SettingPage } from "@/utils/blog-routes";
import { ISSUE_TITLE } from "@/utils/brand";

/** Title when the post is missing or may not be read. */
export const POST_FALLBACK = "글 보기";
/** Title when the blog owner is unknown. */
const BLOG_FALLBACK = "블로그";

const NAMES = {
  feed: "블로그 홈", explore: "주제별 보기", notice: "알림", monthly: "이달의 블로그", bookmarks: "북마크",
  edit: "홈편집", neighbors: "이웃목록", stats: "통계", statsDetail: "통계", comments: "내 댓글",
  messages: "대화", issue: ISSUE_TITLE, support: "문의하기",
} as const;

/** 블로그 관리 pages, named as in the 관리 menu (manage-sidebar.tsx). "" is 블로그관리 홈. */
export const MANAGE_TITLES: Record<ManagePage, string> = {
  "": "블로그 관리",
  posts: "글 관리", "posts/trash": "글 휴지통", pages: "페이지 관리", category: "카테고리 관리", notices: "공지 관리", templates: "서식 관리",
  "setting/contents": "콘텐츠 설정",
  comments: "댓글 관리", "comments/trash": "댓글 휴지통", guestbook: "방명록 관리", "guestbook/trash": "방명록 휴지통",
  "setting/comments": "댓글·방명록 설정",
  "statistics/blog": "방문 통계", "statistics/referrer": "유입 경로",
  "design/sidebar": "사이드바 꾸미기", "design/menu": "메뉴 꾸미기", "design/mobile": "모바일 꾸미기",
  plugins: "플러그인", "link/my": "나의 링크", "setting/blog": "블로그 설정", teamblog: "팀블로그",
};

/** 설정 pages, named as in the 설정 menu (settings-nav.tsx). "" is the 블로그 정보 page it opens on. */
export const SETTING_TITLES: Record<SettingPage, string> = {
  "": "블로그 정보", font: "기본 서체 설정", reset: "블로그 초기화", share: "콘텐츠 공유 설정",
  block: "차단 설정", blocked: "차단된 글목록", "comment-auth": "댓글·안부글 권한",
  "neighbors-mine": "내가 추가한 이웃", "neighbors-me": "나를 추가한 이웃", mutual: "서로이웃 신청",
  "home-edit": "모바일 화면 관리",
};

/** Tab title of a /blog screen. `meName` is the signed-in name ("○○님의 블로그", as in useUser). */
export function pageTitle(route: BlogRoute, meName: string, posts = POSTS): string {
  switch (route.screen) {
    case "blog": {
      // My blog's saved name (블로그 정보 → 블로그 이름), so renaming it changes the tab too; vite dev has no saved name.
      const mine = usesLocalAuth() ? undefined : USERS[ME]?.blogTitle;
      const name = route.owner === ME ? mine ?? `${meName}님의 블로그` : USERS[route.owner]?.blogTitle ?? BLOG_FALLBACK;
      return route.category ? `${route.category} - ${name}` : name;
    }
    case "post": {
      const post = posts.find((p) => p.id === postIdOfKey(route.id));
      return canRead(post, ME) ? post.title : POST_FALLBACK;
    }
    case "guestbook": {
      const name = route.owner === ME ? `${meName}님의 블로그` : USERS[route.owner]?.blogTitle ?? BLOG_FALLBACK;
      return `방명록 - ${name}`;
    }
    case "manage":
      return MANAGE_TITLES[route.page];
    case "settings":
      return SETTING_TITLES[route.page];
    default:
      return NAMES[route.screen];
  }
}
