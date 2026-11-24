// The bottom tab 🧭 탐색 and the top 🔍 search: search box + topic chips + a grid of public posts. No photo shows this screen, so it reuses the blog grid look.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, ME, POSTS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { notReported } from "@/utils/blog-view";
import { useBlogCtx } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";
import { PostRows } from "@/components/blog/post-rows";
import { PostGrid } from "@/components/blog/post-grid";

export function ExplorePage() {
  const [q, setQ] = useState(useSearchParams()[0].get("q") ?? "");
  const [topic, setTopic] = useState<string | null>(null);
  const topics = [...new Set(Object.entries(CATEGORIES).filter(([u]) => u !== ME).flatMap(([, c]) => c))];
  const { b } = useBlogCtx();
  const posts = POSTS
    .filter((p) => p.visibility === "public" && p.userId !== ME)
    .filter(notReported(b.reported))
    .filter((p) => !topic || p.category === topic)
    .filter((p) => !q || p.title.includes(q) || p.body.some((t) => t.includes(q)))
    .sort((a, b) => b.likes - a.likes);
  return (
    <div className="bl-subpage">
      <PageHead title="탐색" back={blogHref.feed} />
      <label className="bl-search">
        <Search size={icon.lg} aria-hidden />
        <input type="search" value={q} placeholder="글 제목, 내용을 검색해보세요." aria-label="블로그 글 검색" onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="bl-chips" role="group" aria-label="주제">
        <button type="button" aria-pressed={!topic} onClick={() => setTopic(null)}>전체</button>
        {topics.map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
      </div>
      {posts.length === 0 ? <p className="bl-empty">검색 결과가 없어요.</p> : q ? <PostRows posts={posts} /> : <PostGrid posts={posts} />}
    </div>
  );
}
