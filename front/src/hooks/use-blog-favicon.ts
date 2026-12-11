// Browser tab icon of the blog being viewed (its 파비콘, button_action.md 8-5·8-13, #395). Without one, or when the screen
// closes, the tab goes back to the site's own icon.
import { useEffect } from "react";

/** Show `href` as the tab icon while it is set. */
export function useBlogFavicon(href: string | undefined) {
  useEffect(() => {
    if (!href) return;
    const old = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = href;
    old?.remove();
    document.head.appendChild(link);
    return () => {
      link.remove();
      if (old) document.head.appendChild(old);
    };
  }, [href]);
}
