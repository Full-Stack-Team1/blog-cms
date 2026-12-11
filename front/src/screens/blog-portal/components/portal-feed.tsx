// Lower left of the blog home: the Tistory-only "인기글 1~5" first (user 2026-12-11, #417), then Naver's "이웃새글"
// (title, a scope picker on the right, post rows, page numbers), then the topic collections (FOCUS).
// "전체" is the same posts as the phone feed (neighbours + recommended; user 2026-11-20: every width shows the same posts).
// Signed out, 이웃새글 asks to sign in, as Naver does.
import { useState } from "react";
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

export function PortalFeed() {
  const { b } = useBlogCtx();
  const guest = isGuest();
  const [scope, setScope] = useState<Scope>("all");
  const [page, setPage] = useState(0);
  const mutual = new Set(MY_NEIGHBORS.filter((n) => n.mutual).map((n) => n.userId));
  const neighbors = feedItems(ME, b.hidden).filter(({ recommended, post }) => scope === "all" || (scope === "neighbors" ? !recommended : mutual.has(post.userId)));
  const pages = Math.max(1, Math.ceil(neighbors.length / PAGE_SIZE));
  const shown = neighbors.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const popular = POSTS.filter((p) => p.visibility === "public" && p.userId !== ME).sort((a, c) => c.likes - a.likes).slice(0, POPULAR_MAX);

  return (
    <div className="bp-left">
      <section aria-labelledby="bp-popular-title" className="bp-popular">
        <header className="bp-section-head"><h2 id="bp-popular-title">인기글</h2></header>
        {popular.length ? <ol>{popular.map((p, i) => <PopularRow key={p.id} id={p.id} rank={i + 1} />)}</ol> : <p className="bl-empty">아직 인기글이 없어요.</p>}
      </section>

      <section aria-labelledby="bp-neighbor-title" className="bp-neighbor">
        <header className="bp-section-head">
          <h2 id="bp-neighbor-title">이웃새글</h2>
          {!guest && (
            <select aria-label="이웃 고르기" value={scope} onChange={(e) => { setScope(e.target.value as Scope); setPage(0); }}>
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
                {Array.from({ length: pages }, (_, n) => <button key={n} type="button" aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)}>{n + 1}</button>)}
              </nav>
            )}
          </>
        )}
      </section>

      {FOCUS.map((f) => (
        <section key={f.title} className="bp-focus" aria-label={f.title}>
          <p className="bp-focus-tag">FOCUS</p>
          <h2>{f.title}</h2>
          <p className="bp-focus-lead">{f.lead}</p>
          {f.postIds.map((id) => POSTS.find((p) => p.id === id && p.visibility === "public")).filter((p) => !!p).map((p) => <PortalPostRow key={p.id} post={p} />)}
        </section>
      ))}
    </div>
  );
}
