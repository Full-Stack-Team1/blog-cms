// Left column of 블로그 관리 (Tistory 관리, measured 2026-11-20): profile card (picture, "○○님의 블로그", address ↗),
// the dark [글쓰기 | ⌄] button (⌄ opens 글 · 공지 · 서식 · 페이지), then 블로그관리 홈 and the groups 콘텐츠 · 댓글·방명록 · 통계 ·
// 꾸미기 · 플러그인 · 링크 · 관리 with their pages; the open page and its group are in the accent colour.
// 수익 (no ads in this project) and 스킨 변경 · 스킨 편집 · 메뉴바/구독 설정 (user 2026-11-20) are left out. Phones fold the menu into "관리 메뉴".
import { Link } from "react-router-dom";
import { useCallback, useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, ExternalLink, FileText, House, LayoutTemplate, Link2, MessageCircle, Plug, Settings, type LucideIcon } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { WRITE_KINDS } from "@/dummy/blog-manage";
import { blogHref, type ManagePage } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";
import { useOutsideClose } from "@/hooks/use-outside-close";

type Item = { label: string; page: ManagePage; also?: ManagePage[] };
type Group = { label: string; Icon: LucideIcon; page?: ManagePage; items: Item[] };
export const MANAGE_MENU: Group[] = [
  { label: "콘텐츠", Icon: FileText, items: [{ label: "글 관리", page: "posts" }, { label: "페이지 관리", page: "pages" }, { label: "카테고리 관리", page: "category" }, { label: "공지 관리", page: "notices" }, { label: "서식 관리", page: "templates" }, { label: "글 휴지통", page: "posts/trash" }, { label: "설정", page: "setting/contents" }] },
  { label: "댓글·방명록", Icon: MessageCircle, items: [{ label: "댓글 관리", page: "comments", also: ["comments/trash"] }, { label: "방명록 관리", page: "guestbook", also: ["guestbook/trash"] }, { label: "설정", page: "setting/comments" }] },
  { label: "통계", Icon: BarChart3, items: [{ label: "방문 통계", page: "statistics/blog" }, { label: "유입 경로", page: "statistics/referrer" }] },
  { label: "꾸미기", Icon: LayoutTemplate, items: [{ label: "사이드바", page: "design/sidebar" }, { label: "메뉴", page: "design/menu" }, { label: "모바일", page: "design/mobile" }] },
  { label: "플러그인", Icon: Plug, page: "plugins", items: [] },
  { label: "링크", Icon: Link2, items: [{ label: "나의 링크", page: "link/my" }] },
  { label: "관리", Icon: Settings, items: [{ label: "블로그", page: "setting/blog" }, { label: "팀블로그", page: "teamblog" }] },
];
const WRITE_TYPE: Record<(typeof WRITE_KINDS)[number], string> = { 글: "", 공지: "notice", 서식: "template", 페이지: "page" };

export function ManageSidebar({ page, phone }: { page: ManagePage; phone: boolean }) {
  const u = useUser(ME);
  const [write, setWrite] = useState(false);
  const close = useCallback(() => setWrite(false), []);
  const ref = useOutsideClose<HTMLDivElement>(write, close);
  const isOn = (it: Item) => it.page === page || !!it.also?.includes(page);
  const nav = (
    <nav aria-label="관리 메뉴" className="bm-lnb">
      <Link className={`bm-lnb-home${page === "" ? " is-on" : ""}`} to={blogHref.manage()} aria-current={page === "" ? "page" : undefined}><House size={icon.lg} aria-hidden /> 블로그관리 홈</Link>
      {MANAGE_MENU.map((g) => {
        const on = g.page === page || g.items.some(isOn);
        return (
          <section key={g.label} className={`bm-lnb-group${on ? " is-on" : ""}`} aria-label={g.label}>
            {g.page
              ? <Link className="bm-lnb-head" to={blogHref.manage(g.page)} aria-current={g.page === page ? "page" : undefined}><g.Icon size={icon.lg} aria-hidden /> {g.label}</Link>
              : <p className="bm-lnb-head"><g.Icon size={icon.lg} aria-hidden /> {g.label}</p>}
            {g.items.length > 0 && (
              <ul>
                {g.items.map((it) => (
                  <li key={it.label}>
                    <Link to={blogHref.manage(it.page)} aria-current={isOn(it) ? "page" : undefined}>{it.label}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </nav>
  );
  return (
    <aside className="bm-side" aria-label="블로그 관리 메뉴">
      <div className="bm-profile">
        <span className="bm-profile-pic"><img loading="lazy" src={u.avatar} alt="" /></span>
        <b>{u.blogTitle}</b>
        <Link to={blogHref.blog(ME)}>{blogHref.blog(ME)} <ExternalLink size={icon.xs} aria-hidden /></Link>
      </div>
      <div ref={ref} className="bm-write">
        <Link to={blogHref.write}>글쓰기</Link>
        <button type="button" aria-label={write ? "글 쓰기 메뉴 닫기" : "글 쓰기 메뉴 열기"} aria-expanded={write} onClick={() => setWrite(!write)}>
          {write ? <ChevronUp size={icon.md} aria-hidden /> : <ChevronDown size={icon.md} aria-hidden />}
        </button>
        {write && (
          <ul className="bm-write-menu">
            {WRITE_KINDS.map((k) => <li key={k}><Link to={`${blogHref.write}${WRITE_TYPE[k] ? `?type=${WRITE_TYPE[k]}` : ""}`}>{k}</Link></li>)}
          </ul>
        )}
      </div>
      {phone ? <details className="bm-lnb-fold"><summary>관리 메뉴</summary>{nav}</details> : nav}
    </aside>
  );
}
