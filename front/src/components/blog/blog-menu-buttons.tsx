// Theme (sun/moon), log out and ☰ at the top right of every blog page. ☰ opens the blog menu (navigation-drawer).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { LogOut, Menu, Moon, Sun } from "lucide-react";
import { IconButton } from "@/ui/components/icon-button";
import NavigationDrawer from "@/components/navigation-drawer";
import { useBlogCtx } from "@/contexts/blog-context";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { signOut } from "@/utils/server-data";

export function BlogMenuButtons() {
  const { b, dark, setDark } = useBlogCtx();
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  // DELETE /api/session, then the sign-in screen (button_action.md 9). The dummy-only dev mode has no session to end.
  const logout = () => {
    if (usesLocalAuth()) { b.say("로그아웃은 서버에 연결한 화면에서 동작해요."); return; }
    void signOut().then(() => navigate(blogHref.login, { replace: true }));
  };
  return (
    <div className="bl-menu-buttons">
      <IconButton icon={dark ? Sun : Moon} label={dark ? "밝은 테마로" : "어두운 테마로"} onClick={() => setDark(!dark)} />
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
