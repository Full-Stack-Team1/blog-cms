// Left sidebar on wide screens (measured on a live Tistory blog 2026-11-20): avatar, blog name, total/today/yesterday, search, all posts with counts,
// tags (server), blog menu, and a back-to-top button bottom right. The theme, log out and ☰ buttons sit top right of the page (BlogApp).
// Top row (팀장 2026-12-12): [←] goes back, then the panel icon folds the sidebar to a thin rail (and opens it again), then [⌂] goes to 블로그 홈.
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowUp, Bell, BookOpen, ChartNoAxesCombined, House, MessageCircle, Newspaper, PanelLeftClose, PanelLeftOpen, PenLine, Search, Settings, Trash2, User, Users, type LucideIcon } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, DAILY_VIEWS, ME } from "@/dummy/blog";
import { postOwner } from "@/utils/server-data";
import { blogPosts, shownCategories } from "@/utils/blog-view";
import { blogHref, type BlogRoute } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { TagList, useBlogTags } from "@/components/blog/tag-list";
import { useCategoryDisplay } from "@/hooks/use-category-display";
import { ISSUE_TITLE } from "@/utils/brand";

/** 블로그 메뉴. Pages that are also in the ☰ menu keep its icon (navigation-drawer.tsx). */
const MENU: { label: string; href: string; screen: string; Icon: LucideIcon }[] = [
  { label: "홈", href: blogHref.feed, screen: "feed", Icon: House },
  { label: "탐색", href: blogHref.explore, screen: "explore", Icon: Search },
  { label: "이달의 블로그", href: blogHref.monthly, screen: "monthly", Icon: BookOpen },
  { label: ISSUE_TITLE, href: blogHref.issue(), screen: "issue", Icon: Newspaper },
  { label: "알림", href: blogHref.notice, screen: "notice", Icon: Bell },
  { label: "글쓰기", href: blogHref.write, screen: "", Icon: PenLine },
  { label: "이웃목록", href: blogHref.neighbors, screen: "neighbors", Icon: Users },
  { label: "댓글", href: blogHref.comments, screen: "comments", Icon: MessageCircle },
  { label: "통계", href: blogHref.stats, screen: "stats", Icon: ChartNoAxesCombined },
  { label: "홈편집", href: blogHref.edit, screen: "edit", Icon: Settings },
  { label: "휴지통", href: blogHref.manage("posts/trash"), screen: "", Icon: Trash2 },
];

/** 꾸미기를 저장한 적 없는 블로그의 순서 (전과 같은 모양). */
const DEFAULT_MODULES = ["프로필", "방문자 수", "검색", "카테고리", "태그", "블로그 메뉴"];

export function BlogSidebar({ route }: { route: BlogRoute }) {
  const navigate = useNavigate();
  // 글 보기는 그 글 주인의 블로그를 그린다. 글을 읽기 전이나 없는 글이면 주인을 몰라서 위 단추만 둔다(전에는 내 블로그가 나왔다).
  const writer = route.screen === "post" ? postOwner(route.id) : null;
  const unknown = route.screen === "post" && writer === null;
  const owner = route.screen === "blog" || route.screen === "guestbook" ? route.owner : writer ?? ME;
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
  // [←]: the page before in this tab; opened straight from an address (nothing before it here), 블로그 홈 instead.
  // react-router gives the first page of a tab the key "default".
  const location = useLocation();
  const back = () => { if (location.key !== "default") navigate(-1); else navigate(blogHref.feed); };
  const open = b.sideOpen;
  const top = (
    <div className="bl-side-top">
      <button type="button" className="bl-side-toggle" aria-label="뒤로 가기" onClick={back}><ArrowLeft size={icon.lg} aria-hidden /></button>
      <button type="button" className="bl-side-toggle" aria-label={open ? "메뉴 접기" : "메뉴 펴기"} aria-expanded={open} onClick={() => b.setSideOpen(!open)}>
        {open ? <PanelLeftClose size={icon.lg} aria-hidden /> : <PanelLeftOpen size={icon.lg} aria-hidden />}
      </button>
      <Link className="bl-side-toggle" to={blogHref.feed} aria-label="블로그 홈"><House size={icon.lg} aria-hidden /></Link>
    </div>
  );
  if (!open || unknown) {
    return (
      <aside className={`bl-side${open ? "" : " is-closed"}`} aria-label="블로그 사이드바">
        {top}
      </aside>
    );
  }
  // 블로그 꾸미기 (유저 시나리오 C15): 주인이 저장한 사이드바 모듈 순서·메뉴·나의 링크대로 그린다. 이 화면이 그릴 수 없는 모듈
  // (공지사항·인기 글·최근 글 등)은 건너뛴다. 저장 전이거나 예시 블로그면 전과 같은 순서.
  const layout = u.sidebarLayout;
  const modules = layout?.modules ?? DEFAULT_MODULES;
  const section: Record<string, ReactNode> = {
    "프로필": (
      <Link key="프로필" className="bl-side-profile" to={blogHref.blog(owner)}>
        <img loading="eager" className="bl-avatar is-side" src={u.avatar} alt="" />
        <b>{u.blogTitle}</b>
        <small>{u.name}</small>
        {u.neighborCount !== undefined && <small>{u.neighborCount}명의 이웃</small>}
      </Link>
    ),
    "방문자 수": (
      <dl key="방문자 수" className="bl-side-count">
        <div><dt>전체</dt><dd>{owner === ME ? DAILY_VIEWS.reduce((s, n) => s + n, 0) : posts.length}</dd></div>
        <div className="is-right"><dt>오늘</dt><dd>{today}</dd></div>
        <div className="is-right"><dt>어제</dt><dd>{yesterday}</dd></div>
      </dl>
    ),
    "검색": (
      <form key="검색" className="bl-side-search" role="search" onSubmit={(e) => { e.preventDefault(); navigate(`${blogHref.explore}${q ? `?q=${encodeURIComponent(q)}` : ""}`); }}>
        <Search size={icon.md} aria-hidden />
        <input value={q} aria-label="블로그 검색" onChange={(e) => setQ(e.target.value)} />
      </form>
    ),
    "카테고리": (
      <div key="카테고리">
        <nav aria-label="분류">
          <Link className="bl-side-title" to={blogHref.blog(owner)} aria-current={route.screen === "blog" && !current ? "page" : undefined}>분류 전체보기{showCount && <> <small>({posts.length})</small></>}</Link>
          <ul className="bl-side-list">
            {shownCategories(CATEGORIES[owner] ?? [], posts).map((c) => (
              <li key={c}><Link to={blogHref.blog(owner, c)} aria-current={current === c ? "page" : undefined} title={c}>{shortName(c)}{showCount && <> <small>({posts.filter((p) => p.category === c).length})</small></>}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="방명록">
          <Link className="bl-side-title" to={blogHref.guestbook(owner)} aria-current={route.screen === "guestbook" ? "page" : undefined}>방명록</Link>
        </nav>
      </div>
    ),
    "태그": tags.length > 0 ? (
      <nav key="태그" id="side-tags" aria-label="태그">
        <p className="bl-side-title">태그</p>
        <TagList owner={owner} tags={tags} current={tag} className="bl-side-tags" />
      </nav>
    ) : null,
    "링크": layout && layout.links.length > 0 ? (
      <nav key="링크" aria-label="나의 링크">
        <p className="bl-side-title">링크</p>
        <ul className="bl-side-list">
          {layout.links.map((l) => <li key={l.url + l.name}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.name}</a></li>)}
        </ul>
      </nav>
    ) : null,
    "블로그 메뉴": (
      <nav key="블로그 메뉴" aria-label="블로그 메뉴">
        <p className="bl-side-title">블로그 메뉴</p>
        <ul className="bl-side-list">
          <li><Link to={blogHref.blog(ME)} aria-current={route.screen === "blog" && route.owner === ME ? "page" : undefined}><User size={icon.md} aria-hidden />내 블로그</Link></li>
          {MENU.map((m) => <li key={m.label}><Link to={m.href} aria-current={route.screen === m.screen ? "page" : undefined}><m.Icon size={icon.md} aria-hidden />{m.label}</Link></li>)}
        </ul>
      </nav>
    ),
  };
  section["[플러그인] 검색창"] = section["검색"];
  // 메뉴 설정 (관리 > 꾸미기 > 메뉴): 홈·태그·방명록은 그 자리로, 직접 넣은 이름은 글자만.
  const menuHref = (label: string) => (label === "홈" ? blogHref.blog(owner) : label === "방명록" ? blogHref.guestbook(owner) : null);
  const shown = [...new Set(modules.map((m) => (m === "[플러그인] 검색창" ? "검색" : m)))];
  return (
    <aside className="bl-side" aria-label="블로그 사이드바">
      {top}
      {layout && layout.menu.length > 0 && (
        <nav aria-label="메뉴" className="bl-side-menu">
          <ul className="bl-side-list">
            {layout.menu.map((m) => {
              const href = menuHref(m);
              return <li key={m}>{href ? <Link to={href}>{m}</Link> : m === "태그" ? <a href="#side-tags">{m}</a> : <span>{m}</span>}</li>;
            })}
          </ul>
        </nav>
      )}
      {shown.map((m) => section[m] ?? null)}
      <div className="bl-floating">
        <button type="button" aria-label="맨 위로" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><ArrowUp size={icon.md} aria-hidden /></button>
      </div>
    </aside>
  );
}
