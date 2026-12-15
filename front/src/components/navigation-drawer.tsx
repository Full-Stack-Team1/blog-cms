// ☰ menu of the blog (opened from the theme · log-out · ☰ buttons at the top right).
// Same groups, order and look as before the move to plain React; choosing an item closes the menu and goes there.
import { useEffect, useRef } from "react";
import { Bookmark, ChartNoAxesCombined, Home, PenLine, Search, Settings, Trash2, User, X, type LucideIcon } from "lucide-react";
import { icon } from "@/ui/theme";
import { IconButton } from "@/ui/components/icon-button";
import { blogHref } from "@/utils/blog-routes";
import { ME } from "@/dummy/blog";

type MenuItem = { key: string; href: string; label: string; Icon: LucideIcon };

/** Group titles kept from the original menu. */
const MAIN_GROUP = "다이어리";
const WRITE_GROUP = "일기 관리";
/** 홈 화면 → blog home, 내 블로그 → my blog (user 2026-11-21: was 마이페이지), then search, stats, bookmarks, 글 휴지통 (팀장 2026-12-15) and settings. */
export const MENU: MenuItem[] = [
  { key: "home", href: blogHref.feed, label: "홈 화면", Icon: Home },
  { key: "myBlog", href: blogHref.blog(ME), label: "내 블로그", Icon: User },
  { key: "search", href: blogHref.explore, label: "검색", Icon: Search },
  { key: "stats", href: blogHref.stats, label: "기록 분석", Icon: ChartNoAxesCombined },
  { key: "bookmarks", href: blogHref.bookmarks, label: "북마크", Icon: Bookmark },
  { key: "trash", href: blogHref.manage("posts/trash"), label: "휴지통", Icon: Trash2 },
  { key: "settings", href: blogHref.settings(), label: "설정", Icon: Settings },
];

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  /** Moves to a blog address inside the app (react-router's navigate). */
  navigate: (href: string) => void;
  /** Key of the current page's item, marked as the current page. */
  current?: string | null;
  /** Asked before leaving the page (unsaved forms); false keeps the user here. */
  beforeLeave?: () => Promise<boolean> | boolean;
};

export default function NavigationDrawer(p: DrawerProps) {
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (!p.open) return;
    opener.current = document.activeElement;
    panel.current?.querySelector<HTMLElement>("button, a, select")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") p.onClose();
      // Keep keyboard focus inside the drawer while it is open.
      if (e.key === "Tab" && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>("button, a, select")].filter((x) => !x.hasAttribute("disabled"));
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [p.open, p]);
  const go = async (href: string) => {
    if (p.beforeLeave && !(await p.beforeLeave())) return;
    p.onClose();
    p.navigate(href);
  };
  return (
    <>
      {p.open && <div className="drawer-backdrop" onClick={p.onClose} />}
      <nav ref={panel} className={`side-drawer menu-drawer ${p.open ? "open" : ""}`} aria-label="메뉴" inert={!p.open}>
        <div className="drawer-head">
          <b>메뉴</b>
          <IconButton icon={X} size="lg" label="메뉴 닫기" onClick={p.onClose} />
        </div>
        <div className="drawer-group" role="group" aria-label={MAIN_GROUP}>
          <span className="drawer-group-title">{MAIN_GROUP}</span>
          {MENU.map(({ key, href, label, Icon }) => (
            <button key={key} className={p.current === key ? "active" : ""} aria-current={p.current === key ? "page" : undefined} onClick={() => void go(href)}>
              <Icon size={icon.md} /> {label}
            </button>
          ))}
        </div>
        <div className="drawer-group" role="group" aria-label={WRITE_GROUP}>
          <span className="drawer-group-title">{WRITE_GROUP}</span>
          <button onClick={() => void go(blogHref.write)}>
            <PenLine size={icon.md} /> 새 글 쓰기
          </button>
        </div>
      </nav>
    </>
  );
}
