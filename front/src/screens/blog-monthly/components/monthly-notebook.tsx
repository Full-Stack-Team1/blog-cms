// The notebook under the shelf (#589, #592). Left page: who writes the blog. Right page: the month's popular post and recent posts.
// Closed, it takes no room; opening unfolds the left page like a book cover. The index tabs are
// the blog's own 분류 (#595): pressing one lists its posts on the right page.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, MY_NEIGHBORS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { categoryTabs, COLORS, coverPost, postTotal, recentPhotos, recentPosts } from "../monthly-view";

/** 내 블로그에는 이웃 버튼이 없다(나를 이웃으로 추가할 수 없음, 유저 시나리오 B6 문제 3). */
function FollowButton({ id }: { id: string }) {
  const { b } = useBlogCtx();
  if (id === ME) return null;
  const neighbor = MY_NEIGHBORS.some((n) => n.userId === id) || b.follows.has(id);
  return (
    <button type="button" className={`bp-follow${neighbor ? " is-on" : ""}`} aria-pressed={neighbor} onClick={() => b.follow(id)}>
      {neighbor ? "이웃" : <><Plus size={icon.sm} aria-hidden /> 이웃추가</>}
    </button>
  );
}

function AboutPage({ id, index }: { id: string; index: number }) {
  const u = useUser(id);
  const photos = recentPhotos(id);
  return (
    <section className={`bm-sheet is-left is-c${index % COLORS}`} data-name={u.blogTitle} aria-label="블로그 소개">
      <div className="bm-who">
        <img className="bl-avatar is-cover" src={u.avatar} alt="" loading="lazy" />
        <div>
          <h2>{u.blogTitle}</h2>
          <p>{u.name} · 글 {postTotal(id)}개</p>
        </div>
      </div>
      {u.intro && <p className="bm-intro"><mark>{u.intro}</mark></p>}
      {photos.length > 0 && (
        <ul className={`bm-photos is-n${photos.length}`}>
          {photos.map(({ src, postId, title }, i) => (
            <li key={src + i}><Link to={blogHref.post(postId)} aria-label={title}><img src={src} alt="" loading="lazy" /></Link></li>
          ))}
        </ul>
      )}
      <div className="bm-rules" aria-hidden />
    </section>
  );
}

function PostsPage({ id, month, category, loading, onClose }: { id: string; month: string; category: string | null; loading: boolean; onClose: () => void }) {
  const posts = recentPosts(id, category);
  const top = category ? null : coverPost(id, month);
  return (
    <section className="bm-sheet is-right" aria-label={category ?? "최근에 쓴 글"}>
      {top && <p className="bm-top"><small>{Number(month.slice(5))}월 인기 글</small><Link to={blogHref.post(top.id)}><mark>{top.title}</mark></Link></p>}
      <h2>{category ?? "최근에 쓴 글"}</h2>
      <ul className="bm-posts">
        {posts.map((p) => (
          <li key={p.id}>
            <time dateTime={p.at}>{Number(p.at.slice(5, 7))}월 {Number(p.at.slice(8, 10))}일</time>
            <Link to={blogHref.post(p.id)}>{p.title}</Link>
          </li>
        ))}
        {posts.length === 0 && <li>{loading ? "글을 가져오고 있어요." : "아직 보여 줄 글이 없어요."}</li>}
      </ul>
      <div className="bm-rules" aria-hidden />
      <div className="bm-act">
        <Link className="bm-go" to={blogHref.blog(id, category)}>{category ? "분류 보러 가기" : "블로그 보러 가기"}</Link>
        <FollowButton id={id} />
        <button type="button" className="bm-close" onClick={onClose}>공책 덮기</button>
      </div>
    </section>
  );
}

function Tab({ name, count, color, on, onPress }: { name: string; count: number; color: number; on: boolean; onPress: () => void }) {
  return (
    <li className={`is-c${color % COLORS}${on ? " is-open" : ""}`}>
      <button type="button" aria-pressed={on} title={name} onClick={onPress}><span>{name}</span> <small>{count}</small></button>
    </li>
  );
}

/** One blog's notebook. Its chosen 분류 is forgotten when another blog is opened (keyed by the blog). */
function Pages({ id, index, month, loading, onClose }: { id: string; index: number; month: string; loading: boolean; onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const tabs = categoryTabs(id);
  const category = tabs.some((t) => t.name === picked) ? picked : null;
  return (
    <div className="bm-note">
      <AboutPage id={id} index={index} />
      <PostsPage id={id} month={month} category={category} loading={loading} onClose={onClose} />
      <ul className="bm-tabs" aria-label="분류">
        <Tab name="전체" count={postTotal(id)} color={index} on={!category} onPress={() => setPicked(null)} />
        {tabs.map((t, i) => <Tab key={t.name} {...t} color={index + i + 1} on={category === t.name} onPress={() => setPicked(t.name)} />)}
      </ul>
    </div>
  );
}

interface Props { panelId: string; ids: readonly string[]; shownId: string; month: string; open: boolean; loading: boolean; onClose: () => void }

export function MonthlyNotebook({ panelId, ids, shownId, month, open, loading, onClose }: Props) {
  return (
    <div id={panelId} className={`bm-fold${open ? " is-open" : ""}`} inert={!open}>
      <div className="bm-fold-in">
        {/* A new key turns the page again when another blog is opened. */}
        <Pages key={shownId} id={shownId} index={ids.indexOf(shownId)} month={month} loading={loading} onClose={onClose} />
      </div>
    </div>
  );
}
