// ☰ 북마크 (/blog/bookmarks, user 2026-11-21): only the posts I bookmarked with the 책갈피 button, newest bookmark first,
// shown as cards (pressing 책갈피 again takes a post off this list). Posts I may no longer read are left out.
import { ME, POSTS } from "@/dummy/blog";
import { canRead, notReported } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";
import { PostCards } from "@/screens/blog-home/components/post-cards";

export function BookmarksPage() {
  const { b } = useBlogCtx();
  const posts = [...b.bookmarks].reverse().map((id) => POSTS.find((p) => p.id === id)).filter((p) => canRead(p, ME)).filter(notReported(b.reported));
  return (
    <div className="bl-subpage bl-bookmarks">
      <PageHead title="북마크" back={blogHref.feed} />
      {posts.length === 0 ? <p className="bl-empty">북마크한 글이 없어요. 글 아래 책갈피를 누르면 여기에 모여요.</p> : <PostCards posts={posts} owner="" />}
    </div>
  );
}
