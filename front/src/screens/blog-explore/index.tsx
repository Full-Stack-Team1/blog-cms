// The bottom tab 🧭 탐색 and the top 🔍 search: search box + topic chips + a grid of public posts. No photo shows this screen, so it reuses the blog grid look.
// Signed in to the server, the posts come from GET /api/search (button_action.md 8-9): 20 a page with [더 보기], 최신순, 인기순 or 정확도순 (with words only),
// the chips are the 주제 of the 발행 window. In vite dev without a server it keeps filtering the stand-in posts.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, ME, POSTS, USERS, type BlogPost } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { shownTopicColumns, useHomeLayout } from "@/utils/home-layout";
import { searchPosts, useServerData, type SearchSort } from "@/utils/server-data";
import { PageHead } from "@/components/blog/page-head";
import { PostRows } from "@/components/blog/post-rows";
import { PostGrid } from "@/components/blog/post-grid";
import { searchDmUsers } from "@/hooks/use-server-chat";

/** Wait after the last key before asking the server. */
const TYPE_PAUSE_MS = 300;
const SORTS: Record<SearchSort, string> = { latest: "최신순", popular: "인기순", accuracy: "정확도순" };

export function ExplorePage() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  // The top bar's search sends a new ?q= while this page is open.
  useEffect(() => setQ(params.get("q") ?? ""), [params]);
  const server = !usesLocalAuth();
  // 위 막대 검색 범위가 블로그·별명·아이디면 (유저 시나리오 C9) 글 대신 블로그(회원) 목록을 보인다.
  const blogScope = params.get("scope") === "blog";
  if (server && blogScope) return <BlogSearch q={q} setQ={setQ} />;
  return <PostSearch q={q} setQ={setQ} server={server} />;
}

/** 블로그 찾기: 별명·아이디가 이 말로 시작하는 회원의 블로그 (GET /api/dm/users?q=, 쪽지 받는 사람 찾기와 같은 검색). */
function BlogSearch({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  const [ids, setIds] = useState<string[] | null>(null);
  useEffect(() => {
    const words = q.trim();
    if (!words) { setIds([]); return; }
    let latest = true;
    setIds(null);
    const t = setTimeout(() => { void searchDmUsers(words).then((found) => { if (latest) setIds(found); }); }, TYPE_PAUSE_MS);
    return () => { latest = false; clearTimeout(t); };
  }, [q]);
  return (
    <div className="bl-subpage">
      <PageHead title="블로그 검색" back={blogHref.feed} />
      <label className="bl-search">
        <Search size={icon.lg} aria-hidden />
        <input type="search" value={q} maxLength={100} placeholder="별명이나 아이디로 블로그를 찾아보세요." aria-label="블로그 검색" onChange={(e) => setQ(e.target.value)} />
      </label>
      {ids === null ? <p className="bl-empty">찾는 중이에요…</p>
        : ids.length === 0 ? <p className="bl-empty">{q.trim() ? "찾는 블로그가 없어요." : "별명이나 아이디를 입력해 주세요."}</p>
        : (
          <ul className="bl-people">
            {ids.map((id) => <li key={id}><Link to={blogHref.blog(id)}><span><b>{USERS[id]?.name ?? id}</b><small>{USERS[id]?.blogTitle ?? ""}</small></span></Link></li>)}
          </ul>
        )}
    </div>
  );
}

function PostSearch({ q, setQ, server }: { q: string; setQ: (q: string) => void; server: boolean }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<SearchSort>("latest");
  // 정확도순 needs words to compare with, so without them its button is gone and the list is 최신순 (#609).
  const words = q.trim() !== "";
  const order: SearchSort = sort === "accuracy" && !words ? "latest" : sort;
  const found = useServerSearch(server, q, topic, order);
  // 운영자가 숨긴 주제는 칩에서 빠진다(#433). 검색도 서버가 빈 목록으로 답한다.
  const layout = useHomeLayout();
  const topics = server ? shownTopicColumns(layout).flat() : [...new Set(Object.entries(CATEGORIES).filter(([u]) => u !== ME).flatMap(([, c]) => c))];
  const posts = server ? found.posts : POSTS
    .filter((p) => p.visibility === "public" && p.userId !== ME)
    .filter((p) => !topic || p.category === topic)
    .filter((p) => !q || p.title.includes(q) || p.body.some((t) => t.includes(q)))
    .sort((a, b) => b.likes - a.likes);
  return (
    <div className="bl-subpage">
      <PageHead title="탐색" back={blogHref.feed} />
      <label className="bl-search">
        <Search size={icon.lg} aria-hidden />
        <input type="search" value={q} maxLength={100} placeholder="글 제목, 내용을 검색해보세요." aria-label="블로그 글 검색" onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="bl-chips" role="group" aria-label="주제">
        <button type="button" aria-pressed={!topic} onClick={() => setTopic(null)}>전체</button>
        {topics.map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
      </div>
      {server && (
        <div className="bl-chips" role="group" aria-label="정렬">
          {(Object.keys(SORTS) as SearchSort[]).filter((s) => words || s !== "accuracy").map((s) => <button key={s} type="button" aria-pressed={order === s} onClick={() => setSort(s)}>{SORTS[s]}</button>)}
        </div>
      )}
      {found.error ? <p className="bl-empty">{found.error}</p>
        : posts.length === 0 ? <p className="bl-empty">{found.loading ? "찾는 중이에요…" : "검색 결과가 없어요."}</p>
        : q ? <PostRows posts={posts} /> : <PostGrid posts={posts} />}
      {found.more && <button type="button" className="bl-outline bl-more" disabled={found.loading} onClick={found.more}>더 보기</button>}
    </div>
  );
}

/** Pages of GET /api/search for these words, topic and order; a new search starts from the first page again. */
function useServerSearch(on: boolean, q: string, topic: string | null, sort: SearchSort) {
  useServerData();
  const [ids, setIds] = useState<string[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = (cursor: string | null, keep: string[], isLatest: () => boolean = () => true) => {
    setLoading(true);
    void searchPosts(q, topic, sort, cursor).then((r) => {
      if (!isLatest()) return;
      setLoading(false);
      if ("error" in r) { setError(r.error); return; }
      setError("");
      setIds([...keep, ...r.ids.filter((id) => !keep.includes(id))]);
      setNext(r.next);
    });
  };
  useEffect(() => {
    if (!on) return;
    let latest = true;
    const t = setTimeout(() => load(null, [], () => latest), TYPE_PAUSE_MS);
    return () => { latest = false; clearTimeout(t); };
    // load reads q, topic and sort, which are the dependencies.
  }, [on, q, topic, sort]);
  const posts = ids.map((id) => POSTS.find((p) => p.id === id)).filter((p): p is BlogPost => !!p);
  return { posts, loading, error, more: on && next ? () => load(next, ids) : null };
}
