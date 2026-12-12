// The 5 bottom tabs on phones (photo post 1 · mine 1): home, explore (a magnifier, user 2026-11-21), write (+), messages, my blog (avatar).
// The 4th tab was 🔔 알림; it became the 종이비행기 1:1 메시지 tab and the bell moved to the top bar, left of log out (user 2026-12-08).
import { useMyNotes } from "@/utils/my-notes";
import { Link } from "react-router-dom";
import { House, Search, Send, SquarePlus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { badgeText } from "@/dummy/chat";
import { blogHref, type BlogRoute } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";
import { useChatCtx } from "@/contexts/chat-context";

/** Line weight of an outline icon, heavier for the open tab (lucide units). */
const STROKE = 2, STROKE_ON = 2.6;

export function BlogBottomTabs({ route }: { route: BlogRoute }) {
  const me = useUser(ME);
  const chat = useChatCtx();
  // 안 읽은 운영자 쪽지(메시지 목록 맨 위 "운영자" 대화)도 같이 센다.
  const unread = chat.unreadTotal + useMyNotes().unread;
  const at = (screen: BlogRoute["screen"]) => route.screen === screen;
  const mine = route.screen === "blog" && route.owner === ME;
  return (
    <nav className="bl-tabs" aria-label="블로그 메뉴">
      <Link to={blogHref.feed} aria-label="홈" aria-current={at("feed") ? "page" : undefined}><House size={icon.xl} aria-hidden fill={at("feed") ? "currentColor" : "none"} /></Link>
      <Link to={blogHref.explore} aria-label="탐색" aria-current={at("explore") ? "page" : undefined}><Search size={icon.xl} aria-hidden strokeWidth={at("explore") ? STROKE_ON : STROKE} /></Link>
      <Link to={blogHref.write} aria-label="글쓰기"><SquarePlus size={icon.xl} aria-hidden /></Link>
      <Link to={blogHref.messages} aria-label={unread ? `메시지, 안 읽은 메시지 ${unread}개` : "메시지"} aria-current={at("messages") ? "page" : undefined} onClick={chat.showList}>
        <Send size={icon.xl} aria-hidden strokeWidth={at("messages") ? STROKE_ON : STROKE} />{unread > 0 && <span className="bl-tab-badge" aria-hidden>{badgeText(unread)}</span>}
      </Link>
      <Link to={blogHref.blog(ME)} aria-label="내 블로그" aria-current={mine ? "page" : undefined} className={mine ? "is-on" : undefined}>
        <img loading="eager" className="bl-tab-avatar" src={me.avatar} alt="" />
      </Link>
    </nav>
  );
}
