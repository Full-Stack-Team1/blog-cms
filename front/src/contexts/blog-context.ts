// What every blog screen needs: screen state, the signed-in name, phone or not, the theme.
import { createContext, useContext } from "react";
import type { BlogState } from "@/hooks/use-blog";
import { USERS, ME, type BlogUser } from "@/dummy/blog";

export type BlogCtx = { b: BlogState; meName: string; phone: boolean; dark: boolean; setDark: (dark: boolean) => void };
export const BlogContext = createContext<BlogCtx | null>(null);

export function useBlogCtx(): BlogCtx {
  const ctx = useContext(BlogContext);
  if (!ctx) throw new Error("useBlogCtx outside BlogApp");
  return ctx;
}

/** A blog user; "me" takes the account's name like the measured app ("○○님의 블로그"). */
export function useUser(id: string): BlogUser {
  const { meName } = useBlogCtx();
  const u = USERS[id] ?? USERS[ME];
  return id === ME ? { ...u, name: meName, blogTitle: `${meName}님의 블로그` } : u;
}
