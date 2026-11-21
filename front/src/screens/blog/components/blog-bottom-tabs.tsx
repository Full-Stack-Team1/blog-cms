// The 5 bottom tabs on phones (photo post 1 · mine 1): home, explore (a magnifier, user 2026-11-21), write (+), notifications, my blog (avatar).
import { Link } from "react-router-dom";
import { Bell, House, Search, SquarePlus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { NOTICES } from "@/dummy/blog";
import { blogHref, type BlogRoute } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";

/** Line weight of an outline icon, heavier for the open tab (lucide units). */
const STROKE = 2, STROKE_ON = 2.6;

export function BlogBottomTabs({ route }: { route: BlogRoute }) {
  const me = useUser(ME);
  const unread = NOTICES.some((n) => !n.read);
  const at = (screen: BlogRoute["screen"]) => route.screen === screen;
  const mine = route.screen === "blog" && route.owner === ME;
  return (
    <nav className="bl-tabs" aria-label="블로그 메뉴">
      <Link to={blogHref.feed} aria-label="홈" aria-current={at("feed") ? "page" : undefined}><House size={icon.xl} aria-hidden fill={at("feed") ? "currentColor" : "none"} /></Link>
      <Link to={blogHref.explore} aria-label="탐색" aria-current={at("explore") ? "page" : undefined}><Search size={icon.xl} aria-hidden strokeWidth={at("explore") ? STROKE_ON : STROKE} /></Link>
      <Link to={blogHref.write} aria-label="글쓰기"><SquarePlus size={icon.xl} aria-hidden /></Link>
      <Link to={blogHref.notice} aria-label={unread ? "알림, 새 알림 있음" : "알림"} aria-current={at("notice") ? "page" : undefined} className="bl-tab-bell">
        <Bell size={icon.xl} aria-hidden strokeWidth={at("notice") ? STROKE_ON : STROKE} />{unread && <span className="bl-dot" aria-hidden />}
      </Link>
      <Link to={blogHref.blog(ME)} aria-label="내 블로그" aria-current={mine ? "page" : undefined} className={mine ? "is-on" : undefined}>
        <img className="bl-tab-avatar" src={me.avatar} alt="" />
      </Link>
    </nav>
  );
}
