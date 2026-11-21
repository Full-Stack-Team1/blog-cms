// True when the CSS layout is "phone" (tokens.css --layout, no width number in code). Updates on resize,
// so DevTools' device mode switches the 글쓰기 and 블로그 screens to their phone arrangement right away.
// Checks again after the first frame and whenever the page box changes size: on a fresh load the
// stylesheet (or a device emulation) can land after the first check, which used to leave the wide layout.
// null until the first check: the server cannot know the width, and guessing "wide" flashed the wide
// layout on phones. Screens hide themselves while it is null (the `is-measuring` class).
import { useLayoutEffect, useState } from "react";
import { isPhone } from "@/ui/theme";

export function usePhoneLayout() {
  const [phone, setPhone] = useState<boolean | null>(null);
  // Layout effect: the first check lands before the browser paints the hydrated page.
  useLayoutEffect(() => {
    const check = () => setPhone(isPhone());
    check();
    const frame = requestAnimationFrame(check);
    window.addEventListener("resize", check);
    const box = typeof ResizeObserver === "function" ? new ResizeObserver(check) : null;
    box?.observe(document.documentElement);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", check);
      box?.disconnect();
    };
  }, []);
  return phone;
}
