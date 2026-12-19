// Every address of the app. The blog reads the rest of its address itself (utils/blog-routes.ts parseBlogPath).
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import BlogApp from "@/screens/blog";
import { BlogStateProvider } from "@/contexts/blog-state";
import { ChatStateProvider } from "@/contexts/chat-context";
import { ThemeProvider } from "@/contexts/theme";
import { SanctionDialog } from "@/components/sanction/sanction-dialog";
import { ME, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { later, loadScreensOnFirstUse } from "@/utils/later";
import { usesLocalAuth } from "@/utils/local-auth";
import { useScrollMemory } from "@/hooks/use-scroll-memory";
import { isServerId, loadBlog, loadGuestHome, loadNotices, loadSession, myName, useServerData } from "@/utils/server-data";

// The writing screen carries the TipTap editor, so it loads only when opened.
const PostEditor = later(() => import("@/screens/post-editor").then((m) => m.default), { keep: false, at: /^\/blog\/write/ });
// 운영자 모드 (#128): large and only the operator opens it, so it loads on its own too.
const OperatorApp = later(() => import("@/screens/operator").then((m) => m.default), { keep: false, at: /^\/moderator/ });
// Opened by their own address, not from the first screen of the blog (#611).
const LoginScreen = later(() => import("@/screens/login").then((m) => m.default), { at: /^\/login/ });
const OnboardingScreen = later(() => import("@/screens/onboarding").then((m) => m.default));
const TermsScreen = later(() => import("@/screens/legal").then((m) => m.TermsScreen));
const PrivacyScreen = later(() => import("@/screens/legal").then((m) => m.PrivacyScreen));

/**
 * The blog and the editor need a signed-in account (GET /api/me): signed out → /login?next=<this address>.
 * `vite` dev without VITE_AUTH_MODE=api keeps the dummy account so the screens can be tried without the server.
 */
const NOTICE_REFRESH_MS = 60_000;
const GUEST_POST = new RegExp(`^${blogHref.feed}/p/([^/]+)/?$`);
const GuestPostPage = later(() => import("@/screens/guest-post").then((m) => m.GuestPostPage), { at: GUEST_POST });
/** The blog home itself (/blog), which signed-out visitors may look at (#417). */
const GUEST_HOME = new RegExp(`^${blogHref.feed}/?$`);

function SignedIn({ children }: { children: ReactNode }) {
  const local = usesLocalAuth();
  const [state, setState] = useState<"wait" | "in" | "out">(local ? "in" : "wait");
  const where = useLocation();
  useEffect(() => {
    if (local) return;
    let live = true;
    loadSession().then((ok) => { if (live) setState(ok ? "in" : "out"); });
    return () => { live = false; };
  }, [local]);
  // 🔔 (8-9): new notices come in without a reload — every minute while the tab is shown, and when it is shown again.
  useEffect(() => {
    if (local || state !== "in") return;
    const refresh = () => { if (document.visibilityState === "visible") void loadNotices(); };
    const timer = window.setInterval(refresh, NOTICE_REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [local, state]);
  // Signed out, the blog home still shows (#417): public posts only, and any other button leads to 로그인 (BlogApp).
  const guestHome = state === "out" && GUEST_HOME.test(where.pathname);
  // Drawn once its lists are in, as signed in (#456): sections appearing one by one pushed the page down (CLS).
  const [guestReady, setGuestReady] = useState(false);
  useEffect(() => {
    if (!guestHome) return;
    let live = true;
    void loadGuestHome().then(() => { if (live) setGuestReady(true); });
    return () => { live = false; };
  }, [guestHome]);
  if (state === "wait") return null;
  if (guestHome) return guestReady ? <>{children}</> : null;
  // Signed out, one post can still be read: /blog/p/<id or slug> shows only that post (search results, shared links, #357).
  const guestPost = state === "out" ? GUEST_POST.exec(where.pathname) : null;
  if (guestPost) return <GuestPostPage id={decodeURIComponent(guestPost[1])} next={where.pathname + where.search} />;
  if (state === "out") return <Navigate to={`${blogHref.login}?${new URLSearchParams({ next: where.pathname + where.search })}`} replace />;
  return <>{children}</>;
}

/** /blog/…: the address after /blog becomes the blog's slug (/blog/me/stats → ["me", "stats"]). */
function BlogPage() {
  const rest = useParams()["*"] ?? "";
  const category = useSearchParams()[0].get("category");
  useServerData();
  const [first, second] = rest.split("/").filter(Boolean);
  const owner = first === "u" ? second ?? "" : "";
  // Someone else's blog by address: their real posts (button_action.md 8-5).
  useEffect(() => { if (!usesLocalAuth() && isServerId(owner)) void loadBlog(owner); }, [owner]);
  return <BlogApp slug={rest.split("/").filter(Boolean).map(decodeURIComponent)} category={category} me={usesLocalAuth() ? USERS[ME].name : myName()} />;
}

export function App() {
  // A new visit starts at the top; Back/Forward returns to where that visit was left (hooks/use-scroll-memory.ts).
  useScrollMemory();
  useEffect(loadScreensOnFirstUse, []);
  return (
    <ThemeProvider>
      <Suspense fallback={null}><Routes>
        <Route path={blogHref.login} element={<LoginScreen />} />
        <Route path={blogHref.onboarding} element={<OnboardingScreen />} />
        <Route path={blogHref.terms} element={<TermsScreen />} />
        <Route path={blogHref.privacy} element={<PrivacyScreen />} />
        <Route path={blogHref.write} element={<SignedIn><PostEditor author={usesLocalAuth() ? USERS[ME].name : myName()} /></SignedIn>} />
        <Route path={`${blogHref.operator}/*`} element={<SignedIn><OperatorApp /></SignedIn>} />
        {/* Likes, bookmarks, the folded sidebar and open conversations stay while moving between /blog pages. */}
        <Route element={<SignedIn><BlogStateProvider><ChatStateProvider><Outlet /></ChatStateProvider></BlogStateProvider></SignedIn>}>
          <Route path={`${blogHref.feed}/*`} element={<BlogPage />} />
        </Route>
        <Route path="*" element={<Navigate to={blogHref.feed} replace />} />
      </Routes></Suspense>
      {/* 차단·활동정지 안내 (#477): 어느 화면에서 403 BANNED·SUSPENDED가 와도 여기서 띄운다. */}
      <SanctionDialog />
    </ThemeProvider>
  );
}
