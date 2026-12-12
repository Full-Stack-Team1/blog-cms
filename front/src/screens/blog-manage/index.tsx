// 블로그 관리 (/blog/manage/...): Tistory 관리 laid out with our blog's top bar (measured 2026-11-20). Left: the 관리 menu;
// right: the page for the address. Wide screens put them side by side (216 + 40 + 894 like Tistory); phones stack them.
// Everything is dummy and stays in this tab; what the server must do is button_action.md 8-13.
import type { ManagePage } from "@/utils/blog-routes";
import { ManageSidebar } from "./components/manage-sidebar";
import { ManageHome } from "./components/manage-home";
import { ManagePosts } from "./components/manage-posts";
import { ManageSimpleList } from "./components/manage-simple-list";
import { ManageCategory } from "./components/manage-category";
import { ManageSettingContents } from "./components/manage-setting-contents";
import { ManageComments } from "./components/manage-comments";
import { ManageGuestbook } from "./components/manage-guestbook";
import { ManageSettingComments } from "./components/manage-setting-comments";
import { ManageStatistics } from "./components/manage-statistics";
import { ManageReferrer } from "./components/manage-referrer";
import { ManageSidebarModules } from "./components/manage-sidebar-modules";
import { ManageOrderableList } from "./components/manage-orderable-list";
import { ManageMobile } from "./components/manage-mobile";
import { ManagePlugins } from "./components/manage-plugins";
import { ManageBlogSetting } from "./components/manage-blog-setting";
import { ManageTeamblog } from "./components/manage-teamblog";
import { ManagePostTrash } from "./components/manage-post-trash";
import { BLOG_MENU, LINK_MAX, MANAGE_NOTICES, MANAGE_PAGES_LIST, MANAGE_TEMPLATES } from "@/dummy/blog-manage";

/** The page body for an address (a plain function, so this file holds one component). */
function pageBody(page: ManagePage) {
  switch (page) {
    case "": return <ManageHome />;
    case "posts": return <ManagePosts />;
    case "posts/trash": return <ManagePostTrash />;
    case "pages": return <ManageSimpleList title="페이지 관리" noun="페이지" kind="page" items={MANAGE_PAGES_LIST} />;
    case "notices": return <ManageSimpleList title="공지 관리" noun="공지" kind="notice" items={MANAGE_NOTICES} />;
    case "templates": return <ManageSimpleList title="서식 관리" noun="서식" kind="template" items={MANAGE_TEMPLATES} />;
    case "category": return <ManageCategory />;
    case "setting/contents": return <ManageSettingContents />;
    case "comments": return <ManageComments trash={false} />;
    case "comments/trash": return <ManageComments trash />;
    case "guestbook": return <ManageGuestbook trash={false} />;
    case "guestbook/trash": return <ManageGuestbook trash />;
    case "setting/comments": return <ManageSettingComments />;
    case "statistics/blog": return <ManageStatistics />;
    case "statistics/referrer": return <ManageReferrer />;
    case "design/sidebar": return <ManageSidebarModules />;
    case "design/menu": return <ManageOrderableList kind="menu" title="메뉴" note="블로그에 메뉴를 추가/삭제하고 순서를 변경할 수 있습니다." items={BLOG_MENU} addLabel="메뉴 추가" fields={["메뉴 이름"]} preview />;
    case "design/mobile": return <ManageMobile />;
    case "plugins": return <ManagePlugins />;
    case "link/my": return <ManageOrderableList kind="links" title="나의 링크" note="자주 찾는 사이트를 링크에 추가해 블로그에 표시할 수 있습니다." items={[]} addLabel="링크 추가" fields={["url을 입력해주세요", "이름"]} max={LINK_MAX} />;
    case "setting/blog": return <ManageBlogSetting />;
    case "teamblog": return <ManageTeamblog />;
  }
}

export function ManageScreen({ page, phone }: { page: ManagePage; phone: boolean }) {
  return (
    <div className="bm">
      <ManageSidebar page={page} phone={phone} />
      <div className="bm-main" key={page}>{pageBody(page)}</div>
    </div>
  );
}
