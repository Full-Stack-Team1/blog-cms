// The open notebook on the desk (#589). Left page: who writes the blog. Right page: what they wrote lately.
// On wide screens the index tabs on the right edge switch the blog, like the books on the shelf below.
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, MY_NEIGHBORS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { COLORS, postTotal, recentPhotos, recentPosts, shortName } from "../monthly-view";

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

function AboutPage({ id }: { id: string }) {
  const u = useUser(id);
  const photos = recentPhotos(id);
  return (
    <section className="bm-sheet is-left" aria-label="블로그 소개">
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

function PostsPage({ id, loading }: { id: string; loading: boolean }) {
  const posts = recentPosts(id);
  return (
    <section className="bm-sheet is-right" aria-label="최근에 쓴 글">
      <h2>최근에 쓴 글</h2>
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
        <Link className="bm-go" to={blogHref.blog(id)}>블로그 보러 가기</Link>
        <FollowButton id={id} />
      </div>
    </section>
  );
}

function Tab({ id, index, open, onOpen }: { id: string; index: number; open: boolean; onOpen: () => void }) {
  const u = useUser(id);
  return (
    <li className={`is-c${index % COLORS}${open ? " is-open" : ""}`}>
      <button type="button" aria-pressed={open} aria-label={u.blogTitle} title={u.blogTitle} onClick={onOpen}>{shortName(u.blogTitle).slice(0, 2)}</button>
    </li>
  );
}

export function MonthlyNotebook({ ids, openId, loading, onOpen }: { ids: readonly string[]; openId: string; loading: boolean; onOpen: (id: string) => void }) {
  return (
    <div className="bm-note">
      <AboutPage id={openId} />
      <PostsPage id={openId} loading={loading} />
      <ul className="bm-tabs">
        {ids.map((id, i) => <Tab key={id} id={id} index={i} open={id === openId} onOpen={() => onOpen(id)} />)}
      </ul>
    </div>
  );
}
