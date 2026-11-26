// Every address of the app. The blog reads the rest of its address itself (utils/blog-routes.ts parseBlogPath).
import { Navigate, Outlet, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import BlogApp from "@/screens/blog";
import PostEditor from "@/screens/post-editor";
import { BlogStateProvider } from "@/contexts/blog-state";
import { ThemeProvider } from "@/contexts/theme";
import { ME, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useScrollMemory } from "@/hooks/use-scroll-memory";

/** /blog/…: the address after /blog becomes the blog's slug (/blog/me/stats → ["me", "stats"]). */
function BlogPage() {
  const rest = useParams()["*"] ?? "";
  const category = useSearchParams()[0].get("category");
  return <BlogApp slug={rest.split("/").filter(Boolean).map(decodeURIComponent)} category={category} me={USERS[ME].name} />;
}

export function App() {
  // A new visit starts at the top; Back/Forward returns to where that visit was left (hooks/use-scroll-memory.ts).
  useScrollMemory();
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
