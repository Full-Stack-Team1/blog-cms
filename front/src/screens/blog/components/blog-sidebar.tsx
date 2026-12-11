// Left sidebar on wide screens (measured on a live Tistory blog 2026-11-20): avatar, blog name, total/today/yesterday, search, all posts with counts,
// tags (server), blog menu, and a back-to-top button bottom right. [←] on top folds it to a thin rail with [→] to open it again (user 2026-11-20). The theme, log out and ☰ buttons sit top right of the page (BlogApp).
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, DAILY_VIEWS, ME, POSTS } from "@/dummy/blog";
import { blogPosts } from "@/utils/blog-view";
import { blogHref, type BlogRoute } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { TagList, useBlogTags } from "@/components/blog/tag-list";
import { useCategoryDisplay } from "@/hooks/use-category-display";

const MENU = [
  { label: "홈", href: blogHref.feed, screen: "feed" },
  { label: "탐색", href: blogHref.explore, screen: "explore" },
  { label: "이달의 블로그", href: blogHref.monthly, screen: "monthly" },
  { label: "blog's issue", href: blogHref.issue(), screen: "issue" },
  { label: "알림", href: blogHref.notice, screen: "notice" },
  { label: "글쓰기", href: blogHref.write, screen: "" },
  { label: "이웃목록", href: blogHref.neighbors, screen: "neighbors" },
  { label: "댓글", href: blogHref.comments, screen: "comments" },
  { label: "통계", href: blogHref.stats, screen: "stats" },
  { label: "홈편집", href: blogHref.edit, screen: "edit" },
];

export function BlogSidebar({ route }: { route: BlogRoute }) {
  const navigate = useNavigate();
  const owner = route.screen === "blog" || route.screen === "guestbook" ? route.owner : route.screen === "post" ? POSTS.find((p) => p.id === route.id)?.userId ?? ME : ME;
  const u = useUser(owner);
  const posts = blogPosts(owner, ME);
  const current = route.screen === "blog" ? route.category : null;
  const [params] = useSearchParams();
  const tag = route.screen === "blog" ? params.get("tag") : null;
  const tags = useBlogTags(owner, posts.length);
  const [q, setQ] = useState("");
  const today = owner === ME ? DAILY_VIEWS[DAILY_VIEWS.length - 1] : 0;
  const yesterday = owner === ME ? DAILY_VIEWS[DAILY_VIEWS.length - 2] : 0;
  const { b } = useBlogCtx();
  // The owner's 카테고리 설정 and neighbour count (#410), as the phone's category panel and cover show them.
  const { shortName, showCount } = useCategoryDisplay(owner);
  if (!b.sideOpen) {
    return (
      <aside className="bl-side is-closed" aria-label="블로그 사이드바">
        <button type="button" className="bl-side-toggle" aria-label="메뉴 펴기" aria-expanded={false} onClick={() => b.setSideOpen(true)}><ArrowRight size={icon.lg} aria-hidden /></button>
      </aside>
    );
  }
  return (
    <aside className="bl-side" aria-label="블로그 사이드바">
      <button type="button" className="bl-side-toggle" aria-label="메뉴 접기" aria-expanded onClick={() => b.setSideOpen(false)}><ArrowLeft size={icon.lg} aria-hidden /></button>
      <Link className="bl-side-profile" to={blogHref.blog(owner)}>
        <img className="bl-avatar is-side" src={u.avatar} alt="" />
        <b>{u.blogTitle}</b>
        <small>{u.name}</small>
        {u.neighborCount !== undefined && <small>{u.neighborCount}명의 이웃</small>}
      </Link>
      <dl className="bl-side-count">
        <div><dt>전체</dt><dd>{owner === ME ? DAILY_VIEWS.reduce((s, n) => s + n, 0) : posts.length}</dd></div>
        <div className="is-right"><dt>오늘</dt><dd>{today}</dd></div>
        <div className="is-right"><dt>어제</dt><dd>{yesterday}</dd></div>
      </dl>
      <form className="bl-side-search" role="search" onSubmit={(e) => { e.preventDefault(); navigate(`${blogHref.explore}${q ? `?q=${encodeURIComponent(q)}` : ""}`); }}>
        <Search size={icon.md} aria-hidden />
        <input value={q} aria-label="블로그 검색" onChange={(e) => setQ(e.target.value)} />
      </form>
      <nav aria-label="분류">
        <Link className="bl-side-title" to={blogHref.blog(owner)} aria-current={route.screen === "blog" && !current ? "page" : undefined}>분류 전체보기{showCount && <> <small>({posts.length})</small></>}</Link>
        <ul className="bl-side-list">
          {(CATEGORIES[owner] ?? []).map((c) => (
            <li key={c}><Link to={blogHref.blog(owner, c)} aria-current={current === c ? "page" : undefined} title={c}>{shortName(c)}{showCount && <> <small>({posts.filter((p) => p.category === c).length})</small></>}</Link></li>
          ))}
        </ul>
      </nav>
      <nav aria-label="방명록">
        <Link className="bl-side-title" to={blogHref.guestbook(owner)} aria-current={route.screen === "guestbook" ? "page" : undefined}>방명록</Link>
      </nav>
      {tags.length > 0 && (
        <nav aria-label="태그">
          <p className="bl-side-title">태그</p>
          <TagList owner={owner} tags={tags} current={tag} className="bl-side-tags" />
        </nav>
      )}
      <nav aria-label="블로그 메뉴">
        <p className="bl-side-title">블로그 메뉴</p>
        <ul className="bl-side-list">
          <li><Link to={blogHref.blog(ME)} aria-current={route.screen === "blog" && route.owner === ME ? "page" : undefined}>내 블로그</Link></li>
          {MENU.map((m) => <li key={m.label}><Link to={m.href} aria-current={route.screen === m.screen ? "page" : undefined}>{m.label}</Link></li>)}
        </ul>
      </nav>
      <div className="bl-floating">
        <button type="button" aria-label="맨 위로" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp size={icon.md} aria-hidden /></button>
      </div>
    </aside>
  );
}
