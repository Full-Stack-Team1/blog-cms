// 글 카드 (docs/dm-chat-design.md R5, 3-3): ① author photo + name / line / ② cover photo (none → no row) / line / ③ title + body,
// three lines then "…" (D4). It reads the post every time, so a deleted or private post shows "볼 수 없는 글이에요" (D5).
import { Link } from "react-router-dom";
import { POSTS, USERS, ME } from "@/dummy/blog";
import { canRead } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";

export function PostShareCard({ postId, mine }: { postId: string; mine: boolean }) {
  const post = POSTS.find((p) => p.id === postId);
  const cls = `bl-chat-card${mine ? " is-mine" : ""}`;
  if (!canRead(post, ME)) return <div className={`${cls} is-gone`}><p>볼 수 없는 글이에요</p></div>;
  const author = USERS[post.userId];
  const cover = post.photos[0];
  return (
    <Link className={cls} to={blogHref.post(post.id)} aria-label={`${author.name}의 글: ${post.title}`}>
      <span className="bl-chat-card-who"><img className="bl-avatar is-comment" src={author.avatar} alt="" loading="lazy" /><b>{author.name}</b></span>
      {cover && <img className="bl-chat-card-cover" src={cover} alt="" loading="lazy" />}
      <span className="bl-chat-card-text"><strong>{post.title}</strong><span>{post.body.join(" ")}</span></span>
    </Link>
  );
}
