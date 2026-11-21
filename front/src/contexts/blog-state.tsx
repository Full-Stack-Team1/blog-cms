// Keeps the blog's in-tab state (likes, bookmarks, folded sidebar …) while moving between /blog pages. It wraps the /blog routes
// in app.tsx, which stay mounted across those moves; each page's BlogApp would otherwise start fresh (found 2026-11-21).
import { createContext, useContext, type ReactNode } from "react";
import { useBlog, type BlogState } from "@/hooks/use-blog";

const BlogStateContext = createContext<BlogState | null>(null);

export function BlogStateProvider({ children }: { children: ReactNode }) {
  return <BlogStateContext.Provider value={useBlog()}>{children}</BlogStateContext.Provider>;
}

/** The shared state when a BlogStateProvider is above (the /blog layout), else null. */
export const useSharedBlogState = () => useContext(BlogStateContext);
