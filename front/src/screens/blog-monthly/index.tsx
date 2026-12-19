// 이달의 블로그 (/blog/monthly), opened from the top menu. Phones and wide screens show the same content.
// A display shelf with one book per blog (its cover is the blog's most popular post of the month, #592). Pressing a book
// unfolds a notebook about that blog under the shelf; pressing it again folds it. It introduces blogs; it is not a ranking.
// How blogs are picked: button_action.md 8-11.
import { useEffect, useId, useRef, useState } from "react";
import { MONTHLY_BLOGS, TODAY } from "@/dummy/blog";
import { isServerId, loadBlog, useServerData } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";
import { MonthlyNotebook } from "./components/monthly-notebook";
import { MonthlyShelf } from "./components/monthly-shelf";

/** How long the desk takes to grow (monthly-library.css .bm-fold), in ms, with a little room. */
const GROW_MS = 520;

/** Scrolls along while the desk grows, so the notebook is seen unfolding. Returns a stop function. */
function followFold(fold: HTMLElement): () => void {
  const style = getComputedStyle(fold);
  const [above, below] = [parseFloat(style.scrollMarginTop) || 0, parseFloat(style.scrollMarginBottom) || 0];
  const end = performance.now() + GROW_MS;
  let frame = 0;
  const step = () => {
    const box = fold.getBoundingClientRect();
    // Down until its end shows, but never past its start.
    const by = Math.min(box.bottom - (window.innerHeight - below), box.top - above);
    if (by > 0) window.scrollBy({ top: by, behavior: "instant" });
    if (performance.now() < end) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

export function MonthlyPage() {
  useServerData();
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const panelId = useId();
  const page = useRef<HTMLDivElement>(null);
  // The server counts this month in Korean time; the vite dev mode keeps the stand-in day.
  const month = (usesLocalAuth() ? TODAY : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString()).slice(0, 7);
  const monthName = `${Number(month.slice(5))}월`;
  // The last opened blog stays in the notebook while it folds.
  const shownId = picked && MONTHLY_BLOGS.includes(picked) ? picked : MONTHLY_BLOGS[0];
  // The monthly answer has no post list, so an opened blog's public posts are read once per visit.
  const needs = open && !usesLocalAuth() && shownId !== undefined && isServerId(shownId) && !loaded.has(shownId);
  useEffect(() => {
    if (!needs) return;
    let live = true;
    void loadBlog(shownId).finally(() => { if (live) setLoaded((s) => new Set(s).add(shownId)); });
    return () => { live = false; };
  }, [needs, shownId]);
  useEffect(() => {
    const fold = open ? page.current?.querySelector<HTMLElement>(".bm-fold") : null;
    return fold ? followFold(fold) : undefined;
  }, [open, picked]);
  const openBlog = (id: string) => { setPicked(id); setOpen(true); };
  const pressBook = (id: string) => { if (open && id === shownId) setOpen(false); else openBlog(id); };
  return (
    <div className="bl-subpage bm-month" ref={page}>
      <PageHead title={`${monthName} 이달의 블로그`} back={blogHref.feed} />
      {shownId ? <>
        <p className="bm-lead">블로그마다 {monthName}에 가장 인기 있던 글을 표지로 꽂아 뒀어요. 책을 누르면 아래에 펼쳐져요.</p>
        <MonthlyShelf ids={MONTHLY_BLOGS} month={month} openId={open ? shownId : null} controls={panelId} onPress={pressBook} />
        <MonthlyNotebook panelId={panelId} ids={MONTHLY_BLOGS} shownId={shownId} month={month} open={open} loading={needs} onOpen={openBlog} onClose={() => setOpen(false)} />
      </> : <p className="bl-empty">이번 달에 글을 올린 블로그가 아직 없어요.</p>}
    </div>
  );
}
