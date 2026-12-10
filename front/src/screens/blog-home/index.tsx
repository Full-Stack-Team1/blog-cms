// One person's blog. My blog shows every post; someone else's shows public posts only (visibility is per post, user 2026-11-20).
// Phone: cover + "게시판 ⌄" + 3 views (photo mine 1·2). Wide: a centred title head + list, like Tistory.
// ?tag= (사이드바·카테고리 창의 태그) shows only the posts with that tag, as the server lists them.
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, LayoutList, Menu, ScanSearch } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { blogPosts } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useGoBack } from "@/hooks/use-go-back";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadTagPosts } from "@/utils/server-data";
import { BlogCover } from "./components/blog-cover";
import { ViewSwitch } from "./components/view-switch";
import { PostGrid } from "@/components/blog/post-grid";
import { PostRows } from "@/components/blog/post-rows";
import { PostCards } from "./components/post-cards";

export function BlogHome({ owner, category }: { owner: string; category: string | null }) {
  const { b, phone } = useBlogCtx();
  const goBack = useGoBack(blogHref.feed);
  const u = useUser(owner);
  const tag = useSearchParams()[0].get("tag");
  // The ids the server gives for ?tag=; null while there is no tag (or in the vite dev mode, which has no tags).
  const [tagged, setTagged] = useState<string[] | null>(null);
  useEffect(() => {
    setTagged(null);
    if (!tag || usesLocalAuth()) return;
    let live = true;
    void loadTagPosts(owner, tag).then((ids) => { if (live) setTagged(ids ?? []); });
    return () => { live = false; };
  }, [owner, tag]);
  const all = blogPosts(owner, ME, tag ? null : category);
  const posts = tag && tagged ? all.filter((p) => tagged.includes(p.id)) : tag && !usesLocalAuth() ? [] : all;
  const heading = tag ? `#${tag}` : category;
  // The top bar turns white with the blog name once the cover has scrolled away (사진 mine 2).
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    if (!phone) return;
    const cover = document.querySelector(".bl-cover");
    const onScroll = () => setSolid(!!cover && cover.getBoundingClientRect().bottom <= 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [phone]);

  return (
    <div className="bl-home">
      {phone && (
        <header className={`bl-top is-blog${solid ? " is-solid" : ""}`}>
          <button type="button" className="bl-top-icon" aria-label="뒤로" onClick={goBack}><ChevronLeft size={icon.xl} aria-hidden /></button>
          {solid && <span className="bl-top-title"><LayoutList size={icon.lg} aria-hidden /> {u.blogTitle}</span>}
          <Link className="bl-top-icon is-right" to={blogHref.explore} aria-label="블로그 안 검색"><ScanSearch size={icon.xl} aria-hidden /></Link>
          <button type="button" className="bl-top-icon" aria-label="카테고리" onClick={() => b.setSheet({ kind: "category" })}><Menu size={icon.xl} aria-hidden /></button>
        </header>
      )}
      {phone ? <BlogCover owner={owner} /> : (
        <header className="bl-wide-head">
          <h1>{heading ?? "전체 글"}</h1>
          <p>{u.blogTitle}</p>
        </header>
      )}
      <div className="bl-board">
        <button type="button" className="bl-board-name" onClick={() => b.setSheet({ kind: "category" })}>
          {heading ?? "전체글"} <ChevronDown size={icon.lg} aria-hidden />
        </button>
        {phone && <Link className="bl-board-guestbook" to={blogHref.guestbook(owner)}>방명록</Link>}
        <ViewSwitch />
      </div>
      {posts.length === 0 ? <p className="bl-empty">{tag ? (tagged ? "이 태그가 붙은 글이 없어요." : "불러오는 중이에요…") : owner === ME ? "아직 쓴 글이 없어요." : "공개된 글이 없어요."}</p>
        : b.view === "grid" ? <PostGrid posts={posts} /> : b.view === "list" ? <PostRows posts={posts} /> : <PostCards posts={posts} owner={owner} />}
    </div>
  );
}
