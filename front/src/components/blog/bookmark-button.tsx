// 책갈피 on every blog post (user 2026-11-21): the same Bookmark icon as ☰ 북마크. Pressing it bookmarks the post (filled icon)
// or takes the bookmark off; ☰ 북마크 lists the bookmarked posts. Kept in this tab until the server exists (button_action.md 8-14).
import { Bookmark } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";

export function BookmarkButton({ postId, className, size = "xl" }: { postId: string; className: string; size?: "lg" | "xl" }) {
  const { b } = useBlogCtx();
  const on = b.bookmarks.has(postId);
  return (
    <button type="button" className={`${className} is-bookmark`} aria-pressed={on} aria-label={on ? "북마크 해제" : "북마크"}
      onClick={() => { b.toggleBookmark(postId); b.say(on ? "북마크를 해제했어요." : "북마크했어요. ☰ 북마크에서 모아 볼 수 있어요."); }}>
      <Bookmark size={icon[size]} fill={on ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}
