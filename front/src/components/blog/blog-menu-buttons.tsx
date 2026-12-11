// Theme (sun/moon), log out and ☰ at the top right of every blog page. ☰ opens the blog menu (navigation-drawer).
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { Bell, LogOut, Menu, Moon, Sun } from "lucide-react";
import { IconButton } from "@/ui/components/icon-button";
import { icon } from "@/ui/theme";
import NavigationDrawer from "@/components/navigation-drawer";
import { useBlogCtx } from "@/contexts/blog-context";
import { NOTICES } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { localSignOut, usesLocalAuth } from "@/utils/local-auth";
import { signOut } from "@/utils/server-data";

export function BlogMenuButtons() {
  const { dark, setDark, phone } = useBlogCtx();
  const unread = NOTICES.some((n) => !n.read);
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  // DELETE /api/session, then the sign-in screen (button_action.md 9). Local sign-in (vite dev) clears its saved session.
  const logout = () => {
    if (usesLocalAuth()) { localSignOut(); navigate(blogHref.login, { replace: true }); return; }
    void signOut().then(() => navigate(blogHref.login, { replace: true }));
  };
  return (
    <div className="bl-menu-buttons">
      <IconButton icon={dark ? Sun : Moon} label={dark ? "밝은 테마로" : "어두운 테마로"} onClick={() => setDark(!dark)} />
      {/* Phones: 🔔 알림 sits here, left of log out, since the bottom tab became 메시지 (user 2026-12-08). Wide top bars have their own bell. */}
      {phone && (
        <Link className="bl-menu-bell" to={blogHref.notice} aria-label={unread ? "알림, 새 알림 있음" : "알림"}>
          <Bell size={icon.md} aria-hidden />{unread && <span className="bl-dot" aria-hidden />}
        </Link>
      )}
      <IconButton icon={LogOut} label="로그아웃" onClick={logout} />
      <IconButton icon={Menu} size="lg" label="메뉴" aria-expanded={drawer} onClick={() => setDrawer(true)} />
      {/* Outside .bl so the blog's button/label resets don't restyle the shared drawer. */}
      {createPortal(
        <NavigationDrawer
          open={drawer} onClose={() => setDrawer(false)} navigate={(href) => navigate(href)}
        />, document.body)}
    </div>
  );
}
