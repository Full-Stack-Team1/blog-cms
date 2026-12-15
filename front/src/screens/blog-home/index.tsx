// One person's blog. My blog shows every post; someone else's shows public posts only (visibility is per post, user 2026-11-20).
// Phone: cover + "게시판 ⌄" + 3 views (photo mine 1·2). Wide: a centred title head + list, like Tistory.
// ?tag= (사이드바·카테고리 창의 태그) shows only the posts with that tag, as the server lists them.
// ?sort=oldest (정렬 ⌄, 과제 명세 (1)-필수1) lists them oldest first; the server gives the order (8-5).
// My blog has a 글쓰기 button above the list on wide screens (팀장 2026-12-15); the phone has it in the bottom tabs.
// 전체글 shows the owner's 소개 and 인기글 above the list unless 홈편집 hid them, and the list opens in the owner's 기본 뷰 (#410).
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { ChevronLeft, LayoutList, Menu, PenLine, ScanSearch } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { blogPosts } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useGoBack } from "@/hooks/use-go-back";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadBlogPostOrder, type BlogPostSort } from "@/utils/server-data";
import { BlogCover } from "./components/blog-cover";
import { ViewSwitch } from "./components/view-switch";
import { CategoryDropdown } from "./components/category-dropdown";
import { SortSwitch } from "./components/sort-switch";
import { PostGrid } from "@/components/blog/post-grid";
import { PostRows } from "@/components/blog/post-rows";
import { PostCards } from "./components/post-cards";
import { BlogSections } from "./components/blog-sections";

export function BlogHome({ owner, category }: { owner: string; category: string | null }) {
  const { b, phone } = useBlogCtx();
  const goBack = useGoBack(blogHref.feed);
  const u = useUser(owner);
  const [params, setParams] = useSearchParams();
  const tag = params.get("tag");
  const sort: BlogPostSort = params.get("sort") === "oldest" ? "oldest" : "latest";
  const setSort = (next: BlogPostSort) => setParams((p) => {
    const q = new URLSearchParams(p);
    if (next === "latest") q.delete("sort"); else q.set("sort", next);
    return q;
  }, { replace: true });
  // A tag or 오래된순 asks the server for the order (posts past the 200 already read come too). 최신순 without a tag is the
  // order the lists already have. The vite dev mode has no server: it has no tags and sorts what it has.
  const fromServer = !usesLocalAuth() && (!!tag || sort === "oldest");
  // The ids in the server's order; null while loading or when the server is not asked.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => {
    setOrder(null);
    if (!fromServer) return;
    let live = true;
    void loadBlogPostOrder(owner, { tag, sort }).then((ids) => { if (live) setOrder(ids ?? []); });
    return () => { live = false; };
  }, [owner, tag, sort, fromServer]);
  const all = blogPosts(owner, ME, tag ? null : category);
  const byId = new Map(all.map((p) => [p.id, p]));
  const posts = fromServer
    ? (order ?? []).flatMap((id) => byId.get(id) ?? [])
    : sort === "oldest" ? [...all].reverse() : all;
  const heading = tag ? `#${tag}` : category;
  // The list opens in the owner's 기본 뷰 (GET /api/blogs/:id defaultView); ViewSwitch changes it for this visit only.
  const { setView } = b;
  useEffect(() => { if (u.defaultView) setView(u.defaultView); }, [owner, u.defaultView, setView]);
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
      {!heading && <BlogSections owner={owner} />}
      <div className="bl-board">
        <CategoryDropdown owner={owner} heading={heading} current={tag ? undefined : category} />
        <div className="bl-board-tools">
          {phone && <Link className="bl-board-guestbook" to={blogHref.guestbook(owner)}>방명록</Link>}
          <SortSwitch sort={sort} onChange={setSort} />
          <ViewSwitch />
          {!phone && owner === ME && <Link className="bl-board-write" to={blogHref.write}><PenLine size={icon.md} aria-hidden /> 글쓰기</Link>}
        </div>
      </div>
      {posts.length === 0 ? <p className="bl-empty">{fromServer && !order ? "불러오는 중이에요…" : tag ? "이 태그가 붙은 글이 없어요." : owner === ME ? "아직 쓴 글이 없어요." : "공개된 글이 없어요."}</p>
        : b.view === "grid" ? <PostGrid posts={posts} /> : b.view === "list" ? <PostRows posts={posts} /> : <PostCards posts={posts} owner={owner} />}
    </div>
  );
}
