// Signed out (#417) the top bar has [로그인] in place of the menu buttons, and every card leads to 로그인 (BlogApp).
// Home feed (photo post 1·2): top bar "blog ⌄ · search · theme · log out · ☰ (the blog menu)", then cards of others' public posts. Private posts and my own posts are left out.
import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { feedItems } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { FeedCard } from "./components/feed-card";
import { FeedHotTopic } from "./components/feed-hot-topic";
import { OperatorModeLink } from "@/components/blog/operator-mode-link";
import { BlogMenuButtons } from "@/components/blog/blog-menu-buttons";
import { GuestLoginLink } from "@/components/blog/guest-login";
import { isGuest } from "@/utils/server-data";
import { useHomeLayout } from "@/utils/home-layout";
import { LegalFooter } from "@/screens/legal/legal-footer";
import { ISSUE_TITLE, LOGO_WORD } from "@/utils/brand";

/** What "blog ⌄" lists. Not in the photos, so this is a stand-in: moving between the main places (button_action.md 8절, 확인 필요). */
const LOGO_MENU = [
  { label: "홈 피드", href: blogHref.feed },
  { label: "이달의 블로그", href: blogHref.monthly },
  { label: ISSUE_TITLE, href: blogHref.issue() },
  { label: "내 블로그", href: blogHref.blog(ME) },
  { label: "글쓰기", href: blogHref.write },
];

export function BlogFeed() {
  const { b, phone } = useBlogCtx();
  const [menu, setMenu] = useState(false);
  const items = feedItems(ME, b.hidden);
  // An operator may hide the 핫토픽 area (#433, 블로그 홈 관리); the phone feed follows that one switch.
  const hotShown = useHomeLayout().sections.some((s) => s.key === "hot" && s.visible);
  return (
    <div className="bl-feed">
      {phone && (
        <header className="bl-top is-feed">
          <div className="bl-logo-wrap">
            <button type="button" className="bl-logo" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu(!menu)}>
              {LOGO_WORD} <ChevronDown size={icon.lg} aria-hidden />
            </button>
            {menu && (
              <ul className="bl-menu" role="menu">
                {LOGO_MENU.map((m) => <li key={m.href}><Link role="menuitem" to={m.href} onClick={() => setMenu(false)}>{m.label}</Link></li>)}
              </ul>
            )}
          </div>
          <OperatorModeLink />
          <Link className="bl-top-icon" to={blogHref.explore} aria-label="검색"><Search size={icon.xl} aria-hidden /></Link>
          {isGuest() ? <GuestLoginLink className="bp-login" /> : <BlogMenuButtons />}
        </header>
      )}
      {phone && hotShown && <FeedHotTopic />}
      {!phone && <h1 className="bl-page-title">홈 피드</h1>}
      {items.length ? items.map(({ post, recommended }) => <FeedCard key={post.id} post={post} recommended={recommended} />)
        : <p className="bl-empty">새 글이 없어요.</p>}
      {/* 맨 아래 푸터: 약관 · [문의하기] · 사이트 정보(#435). */}
      <LegalFooter support />
    </div>
  );
}
