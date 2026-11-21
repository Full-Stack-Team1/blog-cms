// 이달의 블로그 (/blog/monthly), opened from the top menu. Phones and wide screens show the same content.
// Each blog: avatar, blog name, intro, 3 recent public photos, [이웃추가]. How blogs are picked: button_action.md 8-11.
import { MONTHLY_BLOGS, TODAY } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";
import { MonthlyBlog } from "./components/monthly-blog";

export function MonthlyPage() {
  const month = Number(TODAY.slice(5, 7));
  return (
    <div className="bl-subpage bm-page">
      <PageHead title={`${month}월 이달의 블로그`} back={blogHref.feed} />
      <p className="bm-lead">이번 달 꾸준히 좋은 글을 올린 블로그를 모았어요.</p>
      <ul className="bm-list">{MONTHLY_BLOGS.map((id) => <MonthlyBlog key={id} id={id} />)}</ul>
    </div>
  );
}
