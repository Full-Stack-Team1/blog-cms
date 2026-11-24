// Every address of the app. The blog reads the rest of its address itself (utils/blog-routes.ts parseBlogPath).
import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import BlogApp from "@/screens/blog";
import PostEditor from "@/screens/post-editor";
import { BlogStateProvider } from "@/contexts/blog-state";
import { ThemeProvider } from "@/contexts/theme";
import { ME, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";

/** /blog/…: the address after /blog becomes the blog's slug (/blog/me/stats → ["me", "stats"]). */
function BlogPage() {
  const rest = useParams()["*"] ?? "";
  const category = useSearchParams()[0].get("category");
  // A new page opens at its top; BrowserRouter keeps the old scroll position otherwise.
  // #comments links scroll down to the comments themselves (screens/blog-post).
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return <BlogApp slug={rest.split("/").filter(Boolean).map(decodeURIComponent)} category={category} me={USERS[ME].name} />;
}

export function App() {
  return (
    <ThemeProvider>
      <Routes>
        <Route path={blogHref.write} element={<PostEditor author={USERS[ME].name} />} />
        {/* Likes, bookmarks and the folded sidebar stay while moving between /blog pages. */}
        <Route element={<BlogStateProvider><Outlet /></BlogStateProvider>}>
          <Route path={`${blogHref.feed}/*`} element={<BlogPage />} />
        </Route>
        <Route path="*" element={<Navigate to={blogHref.feed} replace />} />
      </Routes>
    </ThemeProvider>
  );
}
