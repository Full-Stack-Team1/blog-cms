// The bottom tab 🔔 알림: likes and comments on my posts, and people who added me. No photo shows it, so rows look like 이웃목록.
import { Link } from "react-router-dom";
import { NOTICES, POSTS, USERS } from "@/dummy/blog";
import { relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";

const TEXT = { like: "님이 글에 공감했어요.", comment: "님이 댓글을 남겼어요.", neighbor: "님이 나를 이웃으로 추가했어요." } as const;

export function NoticePage() {
  return (
    <div className="bl-subpage">
      <PageHead title="알림" back={blogHref.feed} />
      <ul className="bl-notice-list">
        {NOTICES.map((n) => {
          const u = USERS[n.userId];
          const post = POSTS.find((p) => p.id === n.postId);
          return (
            <li key={n.id} className={n.read ? undefined : "is-unread"}>
              <Link to={post ? blogHref.post(post.id) : blogHref.blog(n.userId)}>
                <img className="bl-avatar is-row" src={u.avatar} alt="" />
                <span><b>{u.name}</b>{TEXT[n.kind]}<small>{post ? `${post.title} · ` : ""}{relTime(n.at)}</small></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
