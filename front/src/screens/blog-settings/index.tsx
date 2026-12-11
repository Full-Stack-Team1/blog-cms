// 설정 (/blog/me/settings/...): blog settings laid out like the Naver blog admin (user 2026-11-21) — the menu on the left, the page
// on the right, no tabs. 홈편집 lives here as 모바일 > 모바일 화면 관리 (the app shows it as its own page from the phone cover).
// 블로그 정보·기본 서체·콘텐츠 공유 are saved on the server; pages with no server place stay in this tab (button_action.md 8-15).
import { SETTING_FORMS } from "@/dummy/blog-settings";
import type { SettingPage } from "@/utils/blog-routes";
import { HomeEdit } from "@/screens/blog-home-edit";
import { NeighborsPage } from "@/screens/blog-neighbors";
import { SettingsNav } from "./components/settings-nav";
import { SettingsBlogInfo } from "./components/settings-blog-info";
import { SettingsForm } from "./components/settings-form";
import { SettingsReset } from "./components/settings-reset";
import { SettingsEmptyList } from "./components/settings-empty-list";
import { SettingsRequests } from "./components/settings-requests";

/** The page body for an address (a plain function, so this file holds one component). */
function pageBody(page: SettingPage) {
  switch (page) {
    case "": return <SettingsBlogInfo />;
    case "font": case "share": return <SettingsForm form={SETTING_FORMS[page]} section={page} />;
    case "block": case "comment-auth": return <SettingsForm form={SETTING_FORMS[page]} section={page} />;
    case "reset": return <SettingsReset />;
    case "blocked": return <SettingsEmptyList title="차단된 글목록" empty="차단된 글이 없습니다." />;
    case "mutual": return <SettingsRequests />;
    case "neighbors-mine": return <NeighborsPage initialTab="mine" />;
    case "neighbors-me": return <NeighborsPage initialTab="me" />;
    case "home-edit": return <HomeEdit />;
  }
}

export function SettingsScreen({ page, phone }: { page: SettingPage; phone: boolean }) {
  return (
    <div className={`bs${phone ? " is-phone" : ""}`}>
      <SettingsNav page={page} phone={phone} />
      <div className="bs-main" key={page}>{pageBody(page)}</div>
    </div>
  );
}
