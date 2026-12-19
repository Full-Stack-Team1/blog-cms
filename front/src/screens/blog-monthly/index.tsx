// 이달의 블로그 (/blog/monthly), opened from the top menu. Phones and wide screens show the same content.
// An open notebook (the chosen blog) over a library shelf (one book per blog), #589. It introduces blogs; it is not a ranking.
// How blogs are picked: button_action.md 8-11.
import { useEffect, useRef, useState } from "react";
import { MONTHLY_BLOGS, TODAY } from "@/dummy/blog";
import { isServerId, loadBlog, useServerData } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";
import { MonthlyNotebook } from "./components/monthly-notebook";
import { MonthlyShelf } from "./components/monthly-shelf";

export function MonthlyPage() {
  useServerData();
  const [picked, setPicked] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const desk = useRef<HTMLDivElement>(null);
  // The server counts this month in Korean time; the vite dev mode keeps the stand-in day.
  const today = usesLocalAuth() ? TODAY : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString();
  const month = Number(today.slice(5, 7));
  const openId = picked && MONTHLY_BLOGS.includes(picked) ? picked : MONTHLY_BLOGS[0];
  const fromServer = !usesLocalAuth() && openId !== undefined && isServerId(openId);
  // The monthly answer has no post list, so the opened blog's public posts are read once per visit.
  const needs = fromServer && !loaded.has(openId);
  useEffect(() => {
    if (!needs) return;
    let live = true;
    void loadBlog(openId).finally(() => { if (live) setLoaded((s) => new Set(s).add(openId)); });
    return () => { live = false; };
  }, [needs, openId]);
  const openFromShelf = (id: string) => {
    setPicked(id);
    // On a phone the shelf is below the notebook, so the opened page has to come into view.
    desk.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="bl-subpage bm-month">
      <div className="bm-desk" ref={desk}>
        <PageHead title={`${month}월 이달의 블로그`} back={blogHref.feed} />
        {openId ? <MonthlyNotebook ids={MONTHLY_BLOGS} openId={openId} loading={needs} onOpen={setPicked} />
          : <p className="bl-empty">이번 달에 글을 올린 블로그가 아직 없어요.</p>}
      </div>
      {openId && <MonthlyShelf ids={MONTHLY_BLOGS} openId={openId} onOpen={openFromShelf} />}
    </div>
  );
}
