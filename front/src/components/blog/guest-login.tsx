// Signed out on the blog home (#417): where 로그인 comes back to, the [로그인] link, and the click guard that sends every
// other button and link of the page to 로그인. Paging inside the page (핫토픽 1 2 3, 오늘의 블로그 dots, 이웃새글 pages)
// stays: anything inside a tab list or a [data-guest-ok] box works as usual.
import type { MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";

/** /login?next=<where to come back to>. */
export const loginHref = (next: string) => `${blogHref.login}?${new URLSearchParams({ next })}`;

export function GuestLoginLink({ className, children = "로그인" }: { className?: string; children?: string }) {
  return <Link className={className} to={loginHref(blogHref.feed)} data-guest-ok>{children}</Link>;
}

/** onClickCapture for the signed-out home: a link goes to 로그인 and back to that link, any other button back to the home. */
export function useGuestClick(): (e: MouseEvent) => void {
  const navigate = useNavigate();
  return (e) => {
    const el = (e.target as Element).closest("a, button, select, input, textarea, label");
    if (!el || el.closest("[data-guest-ok], [role='tablist']")) return;
    e.preventDefault();
    e.stopPropagation();
    const href = el instanceof HTMLAnchorElement ? el.getAttribute("href") : null;
    navigate(loginHref(href?.startsWith("/") ? href : blogHref.feed));
  };
}
