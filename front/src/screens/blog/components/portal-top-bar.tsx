// Top of the wide blog home (measured on the live Naver blog home 2026-11-20):
// row 1 = logo, [글 ▾ | query] 🔍, profile name ▾, 🔔, theme, log out and ☰ (blog menu); row 2 = 블로그 홈 · 주제별 보기 · 이달의 블로그 (chosen one underlined).
// Signed out (#417): the logo, the tabs and [로그인] only.
// Naver-only services (integrated search, chat, notes, app grid, official blogs, challenges, blog market) were left out.
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Bell, ChevronDown, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, NOTICES } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";
import { OperatorModeLink } from "@/components/blog/operator-mode-link";
import { BlogMenuButtons } from "@/components/blog/blog-menu-buttons";
import { GuestLoginLink } from "@/components/blog/guest-login";
import { isGuest } from "@/utils/server-data";
import { BrandMark } from "@/components/brand/brand-mark";
import { ISSUE_TITLE, LOGO_WORD, SITE_NAME } from "@/utils/brand";

export type PortalTab = "home" | "topic" | "monthly" | "issue";
const TABS: { key: PortalTab; label: string; href: string }[] = [
  { key: "home", label: "블로그 홈", href: blogHref.feed },
  { key: "topic", label: "주제별 보기", href: blogHref.explore },
  { key: "monthly", label: "이달의 블로그", href: blogHref.monthly },
  { key: "issue", label: ISSUE_TITLE, href: blogHref.issue() },
];
/** 검색 범위 (유저 시나리오 C9): 글은 글 검색, 블로그·별명·아이디는 회원(블로그 주인)을 별명·아이디로 찾는다. */
const SCOPES = ["글", "블로그", "별명·아이디"] as const;

export function PortalTopBar({ current }: { current: PortalTab | null }) {
  const navigate = useNavigate();
  const me = useUser(ME);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<(typeof SCOPES)[number]>("글");
  const [menu, setMenu] = useState(false);
  const unread = NOTICES.some((n) => !n.read);
  if (isGuest()) return (
    <header className="bp-top">
      <div className="bp-top-row">
        <Link className="bp-logo" to={blogHref.feed} aria-label={`${SITE_NAME} 첫 화면`} data-guest-ok><BrandMark className="bp-logo-mark" />{LOGO_WORD}</Link>
        <div className="bp-top-right"><GuestLoginLink className="bp-login" /></div>
      </div>
      <nav className="bp-tabs" aria-label="블로그 메뉴">
        {TABS.map((t) => <Link key={t.key} to={t.href} aria-current={current === t.key ? "page" : undefined}>{t.label}</Link>)}
      </nav>
    </header>
  );
  return (
    <header className="bp-top">
      <div className="bp-top-row">
        <Link className="bp-logo" to={blogHref.feed} aria-label={`${SITE_NAME} 첫 화면`}><BrandMark className="bp-logo-mark" />{LOGO_WORD}</Link>
        <form className="bp-search" role="search" onSubmit={(e) => { e.preventDefault(); const params = new URLSearchParams();
          if (q) params.set("q", q);
          if (scope !== "글") params.set("scope", "blog");
          const query = params.toString();
          navigate(`${blogHref.explore}${query ? `?${query}` : ""}`); }}>
          <label className="bp-search-scope">
            <span className="pe-sr">검색 범위</span>
            <select value={scope} onChange={(e) => setScope(e.target.value as (typeof SCOPES)[number])}>{SCOPES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
          <input value={q} placeholder="검색어를 입력하세요." aria-label="검색어" onChange={(e) => setQ(e.target.value)} />
          <button type="submit" aria-label="검색"><Search size={icon.xl} aria-hidden /></button>
        </form>
        <div className="bp-top-right">
          <OperatorModeLink />
          <div className="bp-me">
            <button type="button" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu(!menu)}>
              <img loading="eager" className="bl-avatar" src={me.avatar} alt="" />
              <b>{me.name}</b><ChevronDown size={icon.sm} aria-hidden />
            </button>
            {menu && (
              <ul className="bl-menu is-right" role="menu">
                <li><Link role="menuitem" to={blogHref.blog(ME)}>내 블로그</Link></li>
                <li><Link role="menuitem" to={blogHref.manage()}>블로그 관리</Link></li>
                <li><Link role="menuitem" to={blogHref.manage("statistics/blog")}>통계</Link></li>
              </ul>
            )}
          </div>
          <Link className="bp-icon" to={blogHref.notice} aria-label={unread ? "알림, 새 알림 있음" : "알림"}>
            <Bell size={icon.xxl} aria-hidden />{unread && <span className="bl-dot" aria-hidden />}
          </Link>
          <BlogMenuButtons />
        </div>
      </div>
      <nav className="bp-tabs" aria-label="블로그 메뉴">
        {TABS.map((t) => <Link key={t.key} to={t.href} aria-current={current === t.key ? "page" : undefined}>{t.label}</Link>)}
      </nav>
    </header>
  );
}
