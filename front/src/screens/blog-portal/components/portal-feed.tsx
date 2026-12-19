// Left boxes of the blog home (#433: each is one box an operator can move or hide, BlogPortal places them):
// the Tistory-only "인기글 1~5" (user 2026-12-11, #417), Naver's "이웃새글" (title, a scope picker on the right, post rows, page numbers),
// and the topic collections (FOCUS).
// "전체" is the same posts as the phone feed (neighbours + recommended; user 2026-11-20: every width shows the same posts).
// Signed out, 이웃새글 asks to sign in, as Naver does.
// A box with nothing to show draws nothing (#434), so BlogPortal's empty .bp-box is hidden.
import { useState } from "react";
import { usePageParam } from "@/hooks/use-page-param";
import { FOCUS, ME, MY_NEIGHBORS, POSTS } from "@/dummy/blog";
import { feedItems } from "@/utils/blog-view";
import { useBlogCtx } from "@/contexts/blog-context";
import { PortalPostRow } from "./portal-post-row";
import { PopularRow } from "./popular-row";
import { GuestLoginLink } from "@/components/blog/guest-login";
import { isGuest } from "@/utils/server-data";

type Scope = "all" | "neighbors" | "mutual";
/** Rows per page of 이웃새글. */
const PAGE_SIZE = 5;
/** How many posts the 인기글 list ranks. */
const POPULAR_MAX = 5;

export function PortalPopular() {
  const popular = POSTS.filter((p) => p.visibility === "public" && p.userId !== ME).sort((a, c) => c.likes - a.likes).slice(0, POPULAR_MAX);
  if (popular.length === 0) return null;
  return (
    <section aria-labelledby="bp-popular-title" className="bp-popular">
      <header className="bp-section-head"><h2 id="bp-popular-title">인기글</h2></header>
      <ol>{popular.map((p, i) => <PopularRow key={p.id} id={p.id} rank={i + 1} />)}</ol>
    </section>
  );
}

export function PortalNeighbor() {
  const { b } = useBlogCtx();
  const guest = isGuest();
  const [scope, setScope] = useState<Scope>("all");
  const [asked, setPage] = usePageParam();
  const mutual = new Set(MY_NEIGHBORS.filter((n) => n.mutual).map((n) => n.userId));
  const all = feedItems(ME, b.hidden);
  const neighbors = all.filter(({ recommended, post }) => scope === "all" || (scope === "neighbors" ? !recommended : mutual.has(post.userId)));
  const pages = Math.max(1, Math.ceil(neighbors.length / PAGE_SIZE));
  const page = Math.min(asked, pages) - 1;
  const shown = neighbors.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  // Signed in with no post at all (전체 is empty): the box goes. A narrower pick that finds none still says so.
  if (!guest && all.length === 0) return null;
  return (
    <section aria-labelledby="bp-neighbor-title" className="bp-neighbor">
      <header className="bp-section-head">
        <h2 id="bp-neighbor-title">이웃새글</h2>
        {!guest && (
          <select aria-label="이웃 고르기" value={scope} onChange={(e) => { setScope(e.target.value as Scope); if (asked > 1) setPage(1, { replace: true }); }}>
            <option value="all">전체</option>
            <option value="neighbors">이웃만</option>
            <option value="mutual">서로이웃</option>
          </select>
        )}
      </header>
      {guest ? (
        <div className="bp-guest">
          <p>로그아웃 상태예요.<br />로그인하여 이웃새글을 확인해 보세요.</p>
          <GuestLoginLink className="bp-login" />
        </div>
      ) : (
        <>
          {shown.length ? shown.map(({ post, recommended }) => <PortalPostRow key={post.id} post={post} recommended={recommended} />) : <p className="bl-empty">새 글이 없어요.</p>}
          {pages > 1 && (
            <nav className="bp-pages" aria-label="이웃새글 페이지" data-guest-ok>
              {Array.from({ length: pages }, (_, n) => <button key={n} type="button" aria-current={n === page ? "page" : undefined} onClick={() => { if (n !== page) setPage(n + 1); }}>{n + 1}</button>)}
            </nav>
          )}
        </>
      )}
    </section>
  );
}

/** FOCUS collections; one whose posts are all gone (the server mode drops the stand-in posts) is left out. */
// The FOCUS label sits once above the first group; further groups only add their title and posts (team lead 2026-12-19).
export function PortalFocus() {
  const groups = FOCUS.map((f) => ({ ...f, posts: f.postIds.map((id) => POSTS.find((p) => p.id === id && p.visibility === "public")).filter((p) => !!p) }))
    .filter((f) => f.posts.length > 0);
  if (groups.length === 0) return null;
  return (
    <>
      {groups.map((f, k) => (
        <section key={f.title} className="bp-focus" aria-label={f.title}>
          {k === 0 && <p className="bp-focus-tag">FOCUS</p>}
          <h2>{f.title}</h2>
          <p className="bp-focus-lead">{f.lead}</p>
          {f.posts.map((p) => <PortalPostRow key={p.id} post={p} />)}
        </section>
      ))}
    </>
  );
}
