// Root of the blog screens. Phones follow the Naver blog app layout (photos post · mine).
// Wide: the home, explore and notifications use a top bar + two columns like the Naver blog home (BlogPortal); one person's blog and posts use a Tistory-like left sidebar + body.
// 블로그 관리 (/blog/manage/..., and 통계 on wide screens) uses the Tistory 관리 layout under the same top bar (ManageScreen).
// Data is the dummy in dummy/blog.ts. Server hookup: button_action.md section 8.
import { Suspense, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useBlog } from "@/hooks/use-blog";
import { useTheme } from "@/contexts/theme";
import { usePhoneLayout } from "@/hooks/use-phone-layout";
import { usePageTitle } from "@/hooks/use-page-title";
import { pageTitle } from "@/utils/page-title";
import { isGuest, postOwner, screenUser, useServerData } from "@/utils/server-data";
import { useGuestClick } from "@/components/blog/guest-login";
import { later } from "@/utils/later";
import { blogHref, parseBlogPath, type ManagePage, type SettingPage } from "@/utils/blog-routes";
import { ME, USERS } from "@/dummy/blog";
import { useBlogFavicon } from "@/hooks/use-blog-favicon";
import { BlogContext } from "@/contexts/blog-context";
import { useSharedBlogState } from "@/contexts/blog-state";
import { useChat } from "@/hooks/use-chat";
import { ChatContext, useSharedChat } from "@/contexts/chat-context";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import { ChatPanel } from "@/components/chat/chat-panel";
import { BlogSidebar } from "./components/blog-sidebar";
import { BlogMenuButtons } from "@/components/blog/blog-menu-buttons";
import { BlogBottomTabs } from "./components/blog-bottom-tabs";
import { BlogFeed } from "@/screens/blog-feed";
import { BlogPortal } from "@/screens/blog-portal";
import { PortalTopBar } from "./components/portal-top-bar";
import { BlogHome } from "@/screens/blog-home";
import { PageHead } from "@/components/blog/page-head";
import { ExplorePage } from "@/screens/blog-explore";
import { NoticePage } from "@/screens/blog-notice";
import { MessagesPage } from "@/screens/blog-messages";
import { CommentSheet } from "./components/comment-sheet";
import { MoreSheet } from "./components/more-sheet";
import { CategoryPanel } from "./components/category-panel";

// The screens most visits never open: downloaded when needed (#611). Home, blog, explore and messages start with the app.
const BlogPostPage = later(() => import("@/screens/blog-post").then((m) => m.BlogPostPage), { at: /^\/blog\/p\// });
const HomeEdit = later(() => import("@/screens/blog-home-edit").then((m) => m.HomeEdit));
const NeighborsPage = later(() => import("@/screens/blog-neighbors").then((m) => m.NeighborsPage));
const StatsPage = later(() => import("@/screens/blog-stats").then((m) => m.StatsPage));
const ManageScreen = later(() => import("@/screens/blog-manage").then((m) => m.ManageScreen));
const SettingsScreen = later(() => import("@/screens/blog-settings").then((m) => m.SettingsScreen));
const MyComments = later(() => import("@/screens/blog-my-comments").then((m) => m.MyComments));
const MonthlyPage = later(() => import("@/screens/blog-monthly").then((m) => m.MonthlyPage));
const IssuePageScreen = later(() => import("@/screens/blog-issue").then((m) => m.IssuePageScreen));
const SupportPageScreen = later(() => import("@/screens/blog-support").then((m) => m.SupportPageScreen));
const BookmarksPage = later(() => import("@/screens/blog-bookmarks").then((m) => m.BookmarksPage));
const GuestbookPage = later(() => import("@/screens/blog-guestbook").then((m) => m.GuestbookPage));

/** How long a "not connected yet" notice stays. */
const NOTICE_MS = 2600;
/** Full-screen settings pages have their own top bar and no bottom tabs, as in the app. */
const NO_TABS = new Set(["edit", "neighbors", "stats", "statsDetail", "comments", "manage", "settings"]);
/** Wide screens show these like the Naver blog home (top bar, no personal-blog sidebar). */
const PORTAL = { feed: "home", explore: "topic", notice: "home", messages: null, monthly: "monthly", issue: "issue", support: null, bookmarks: null } as const;

export default function BlogApp({ slug, category, me = "나" }: { slug: string[]; category: string | null; me?: string }) {
  const parsed = parseBlogPath(slug, category);
  // 모르는 /blog/… 주소 (유저 시나리오 C4): 피드를 그리되 주소창도 /blog로 바꾼다(그대로 두면 새로고침·공유에 이상한 주소가 남음).
  const navigate = useNavigate();
  const unknownPath = parsed.screen === "feed" && slug.length > 0;
  useEffect(() => { if (unknownPath) navigate(blogHref.feed, { replace: true }); }, [unknownPath, navigate]);
  // /blog/u/<내 id>: 내 글은 화면에서 ME로 들고 있어서 0개로 보였다. 내 블로그(/blog/me)와 같게 그린다(유저 시나리오 B 댓글 문제 3).
  const route = (parsed.screen === "blog" || parsed.screen === "guestbook") ? { ...parsed, owner: screenUser(parsed.owner) } : parsed;
  // The /blog layout's state when there is one (kept across pages); tests and other hosts get their own.
  const own = useBlog();
  const b = useSharedBlogState() ?? own;
  // 1:1 대화 (docs/dm-chat-design.md): the same way, so an open conversation stays across blog pages.
  const ownChat = useChat();
  const chat = useSharedChat() ?? ownChat;
  const layout = usePhoneLayout();
  const phone = layout === true;
  const [dark, setDark] = useTheme();
  const ctx = useMemo(() => ({ b, meName: me, phone, dark, setDark }), [b, me, phone, dark, setDark]);
  // Read again when server data changes (a saved blog name, a post that just loaded), so the tab title follows.
  useServerData();
  usePageTitle(pageTitle(route, me));
  const { notice, say } = b;
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => say(""), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice, say]);

  const owner = route.screen === "blog" || route.screen === "guestbook" ? route.owner : null;
  // The tab shows the 파비콘 of the blog being read: its home, guestbook or one of its posts (#395).
  const shownBlog = owner ?? (route.screen === "post" ? postOwner(route.id) : null);
  useBlogFavicon(shownBlog ? USERS[shownBlog]?.favicon : undefined);
  const inPortal = !phone && route.screen in PORTAL;
  const portal = inPortal ? PORTAL[route.screen as keyof typeof PORTAL] : null;
  // Wide 통계 is Tistory's 블로그관리 홈 / 방문 통계 (user 2026-11-20); phones keep the app's tabbed 통계 screen.
  const manage: ManagePage | null = route.screen === "manage" ? route.page
    : !phone && route.screen === "stats" ? "" : !phone && route.screen === "statsDetail" ? "statistics/blog" : null;
  // 설정 (Naver admin layout). On wide screens 홈편집 (/blog/me/edit) opens inside it (user 2026-11-21).
  const settings: SettingPage | null = route.screen === "settings" ? route.page : !phone && route.screen === "edit" ? "home-edit" : null;
  const admin = manage !== null || settings !== null;
  // Inside a conversation on a phone the send box sits at the bottom instead of the tabs (3-5).
  const inRoom = phone && route.screen === "messages" && chat.view !== "list";
  // Signed out, only the home shows (app.tsx): its buttons and links lead to 로그인, and the tabs and 메시지 are hidden (#417).
  const guest = isGuest();
  const guestClick = useGuestClick();
  const page = (() => {
    switch (route.screen) {
      case "feed": return phone ? <BlogFeed /> : <BlogPortal />;
      case "blog": return <BlogHome owner={route.owner} category={route.category} />;
      case "post": return <BlogPostPage id={route.id} />;
      case "guestbook": return <GuestbookPage owner={route.owner} />;
      case "edit": return <HomeEdit />;
      case "neighbors": return <NeighborsPage />;
      case "stats": return <StatsPage />;
      case "statsDetail": return <StatsPage back={blogHref.stats} />;
      case "comments": return <MyComments />;
      case "explore": return <ExplorePage />;
      case "notice": return <NoticePage />;
      case "messages": return <MessagesPage />;
      case "monthly": return <MonthlyPage />;
      case "issue": return <IssuePageScreen id={route.id} />;
      case "support": return <SupportPageScreen id={route.id} />;
      case "bookmarks": return <BookmarksPage />;
      case "manage": case "settings": return null;
    }
  })();

  return (
    <BlogContext.Provider value={ctx}>
      <ChatContext.Provider value={chat}>
      <div data-screen={route.screen} onClickCapture={guest ? guestClick : undefined} className={`bl${phone ? " is-phone" : inPortal ? " is-portal" : admin ? " is-manage" : " is-wide"}${admin ? " has-manage" : ""}${settings !== null ? " has-settings" : ""}${b.sideOpen ? "" : " is-side-closed"}${layout === null ? " is-measuring" : ""}`}>
        {(inPortal || (admin && !phone)) && <PortalTopBar current={portal} />}
        {admin && phone && <PageHead title={settings !== null ? "설정" : "블로그 관리"} back={blogHref.blog(ME)} />}
        {!phone && !inPortal && !admin && <BlogSidebar route={route} />}
        {/* Same place as on the blog home: top right (the home has them in its top bar). */}
        {!phone && !inPortal && !admin && <div className="bl-wide-tools"><BlogMenuButtons /></div>}
        <main className="bl-main"><Suspense fallback={<p className="bl-empty is-page is-loading">불러오는 중이에요…</p>}>{manage !== null ? <ManageScreen page={manage} phone={phone} /> : settings !== null ? <SettingsScreen page={settings} phone={phone} /> : page}</Suspense></main>
        {phone && !guest && !NO_TABS.has(route.screen) && !inRoom && <BlogBottomTabs route={route} />}
        {/* Desktop: the floating 메시지 button and its box on every blog screen (R6). Phones use the bottom tab (R7). */}
        {layout === false && !guest && <><ChatPanel /><ChatLauncher /></>}
        {b.sheet?.kind === "comments" && <CommentSheet postId={b.sheet.postId} />}
        {b.sheet?.kind === "more" && <MoreSheet postId={b.sheet.postId} />}
        {b.sheet?.kind === "category" && <CategoryPanel owner={owner ?? ME} current={route.screen === "blog" ? route.category : null} />}
        {notice && <p className="bl-notice" role="status">{notice}</p>}
      </div>
      </ChatContext.Provider>
    </BlogContext.Provider>
  );
}
