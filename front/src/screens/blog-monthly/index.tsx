// 이달의 블로그 (/blog/monthly), opened from the top menu. Phones and wide screens show the same content.
// Each blog: avatar, blog name, intro, 3 recent public photos, [이웃추가]. How blogs are picked: button_action.md 8-11.
import { MONTHLY_BLOGS, TODAY } from "@/dummy/blog";
import { useServerData } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";
import { MonthlyBlog } from "./components/monthly-blog";

export function MonthlyPage() {
  useServerData();
  // The server counts this month in Korean time; the vite dev mode keeps the stand-in day.
  const today = usesLocalAuth() ? TODAY : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString();
  const month = Number(today.slice(5, 7));
  return (
    <div className="bl-subpage bm-page">
      <PageHead title={`${month}월 이달의 블로그`} back={blogHref.feed} />
      <p className="bm-lead">이번 달 공개 글을 많이 올린 블로그를 모았어요.</p>
      {MONTHLY_BLOGS.length === 0 ? <p className="bl-empty">이번 달에 글을 올린 블로그가 아직 없어요.</p>
        : <ul className="bm-list">{MONTHLY_BLOGS.map((id) => <MonthlyBlog key={id} id={id} />)}</ul>}
    </div>
  );
}
