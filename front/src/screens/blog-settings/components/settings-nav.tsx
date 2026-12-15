// Left menu of 설정, like the Naver blog admin (capture 2026-11-21): 기본 정보 관리 · 사생활 보호 · 스팸 차단 관리 · 이웃 관리 ·
// 메뉴·글 관리 (opens our 블로그 관리 pages) · 모바일 > 모바일 화면 관리 (the 홈편집 screen). No tabs on top (user 2026-11-21).
import { Link } from "react-router-dom";
import { blogHref, type ManagePage, type SettingPage } from "@/utils/blog-routes";

type Item = { label: string; page: SettingPage };
type Group = { title: string; items: Item[] };
export const SETTING_MENU: Group[] = [
  { title: "기본 정보 관리", items: [{ label: "블로그 정보", page: "" }, { label: "기본 서체 설정", page: "font" }] },
  { title: "사생활 보호", items: [{ label: "블로그 초기화 · 회원 탈퇴", page: "reset" }, { label: "콘텐츠 공유 설정", page: "share" }] },
  { title: "스팸 차단 관리", items: [{ label: "차단 설정", page: "block" }, { label: "차단된 글목록", page: "blocked" }, { label: "댓글·안부글 권한", page: "comment-auth" }] },
  { title: "이웃 관리", items: [{ label: "내가 추가한 이웃", page: "neighbors-mine" }, { label: "나를 추가한 이웃", page: "neighbors-me" }, { label: "서로이웃 신청", page: "mutual" }] },
];
const MANAGE_LINKS: { label: string; page: ManagePage }[] = [{ label: "글 관리", page: "posts" }, { label: "카테고리 관리", page: "category" }, { label: "댓글 관리", page: "comments" }];
/** 모바일 > 모바일 화면 관리 opens the phone blog's 홈편집 screen (user 2026-11-21). */
export const MOBILE: Group = { title: "모바일", items: [{ label: "모바일 화면 관리", page: "home-edit" }] };

export function SettingsNav({ page, phone }: { page: SettingPage; phone: boolean }) {
  const link = (i: Item) => <li key={i.page}><Link to={blogHref.settings(i.page)} aria-current={i.page === page ? "page" : undefined}>{i.label}</Link></li>;
  const menu = (
    <nav className="bs-menu" aria-label="설정 메뉴">
      {SETTING_MENU.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h3>{g.title}</h3>
          <ul>{g.items.map(link)}</ul>
        </section>
      ))}
      <section aria-label="메뉴·글 관리">
        <h3>메뉴·글 관리</h3>
        <ul>{MANAGE_LINKS.map((m) => <li key={m.page}><Link to={blogHref.manage(m.page)}>{m.label}</Link></li>)}</ul>
      </section>
      <section aria-label={MOBILE.title}>
        <h3>{MOBILE.title}</h3>
        <ul>{MOBILE.items.map(link)}</ul>
      </section>
    </nav>
  );
  return phone ? <details className="bs-menu-fold"><summary>설정 메뉴</summary>{menu}</details> : menu;
}
