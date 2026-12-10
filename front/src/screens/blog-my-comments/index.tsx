// The 💬 button on my blog cover: comments left on my posts (confirmed by the user 2026-11-20). Each goes to its post.
import { Link } from "react-router-dom";
import { COMMENTS, ME, POSTS, USERS } from "@/dummy/blog";
import { dotDateTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";

export function MyComments() {
  const { b } = useBlogCtx();
  const mine = new Set(POSTS.filter((p) => p.userId === ME).map((p) => p.id));
  const list = [...COMMENTS, ...b.added]
    .flatMap((c) => [c, ...c.replies])
    .filter((c) => mine.has(c.postId) && c.userId !== ME)
    .sort((a, c) => c.at.localeCompare(a.at));
  return (
    <div className="bl-subpage">
      <PageHead title="댓글" />
      <ul className="bl-notice-list">
        {list.length === 0 && <li className="bl-empty">아직 받은 댓글이 없어요.</li>}
        {list.map((c) => {
          const u = USERS[c.userId];
          const post = POSTS.find((p) => p.id === c.postId);
          return (
            <li key={c.id}>
              <Link to={blogHref.post(c.postId)}>
                <img className="bl-avatar is-row" src={u.avatar} alt="" loading="lazy" />
                <span><b>{u.name}</b> {c.text}<small>{post?.title} · {dotDateTime(c.at)}</small></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
