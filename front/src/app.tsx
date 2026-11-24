// Every address of the app. The blog reads the rest of its address itself (utils/blog-routes.ts parseBlogPath).
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import BlogApp from "@/screens/blog";
import PostEditor from "@/screens/post-editor";
import LoginScreen from "@/screens/login";
import OnboardingScreen from "@/screens/onboarding";
import { PrivacyScreen, TermsScreen } from "@/screens/legal";
import { BlogStateProvider } from "@/contexts/blog-state";
import { ChatStateProvider } from "@/contexts/chat-context";
import { ThemeProvider } from "@/contexts/theme";
import { ME, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { isServerId, loadBlog, loadSession, myName, useServerData } from "@/utils/server-data";

/**
 * The blog and the editor need a signed-in account (GET /api/me): signed out → /login?next=<this address>.
 * `vite` dev without VITE_AUTH_MODE=api keeps the dummy account so the screens can be tried without the server.
 */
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
  if (state === "wait") return null;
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
  // A new page opens at its top; BrowserRouter keeps the old scroll position otherwise.
  // #comments links scroll down to the comments themselves (screens/blog-post).
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return <BlogApp slug={rest.split("/").filter(Boolean).map(decodeURIComponent)} category={category} me={usesLocalAuth() ? USERS[ME].name : myName()} />;
}

export function App() {
  return (
    <ThemeProvider>
      <Routes>
        <Route path={blogHref.login} element={<LoginScreen />} />
        <Route path={blogHref.onboarding} element={<OnboardingScreen />} />
        <Route path={blogHref.terms} element={<TermsScreen />} />
        <Route path={blogHref.privacy} element={<PrivacyScreen />} />
        <Route path={blogHref.write} element={<SignedIn><PostEditor author={usesLocalAuth() ? USERS[ME].name : myName()} /></SignedIn>} />
        {/* Likes, bookmarks, the folded sidebar and open conversations stay while moving between /blog pages. */}
        <Route element={<SignedIn><BlogStateProvider><ChatStateProvider><Outlet /></ChatStateProvider></BlogStateProvider></SignedIn>}>
          <Route path={`${blogHref.feed}/*`} element={<BlogPage />} />
        </Route>
        <Route path="*" element={<Navigate to={blogHref.feed} replace />} />
      </Routes>
    </ThemeProvider>
  );
}
