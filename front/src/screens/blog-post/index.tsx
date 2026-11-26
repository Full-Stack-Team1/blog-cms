// One post. Wide screens follow the Tistory post page: centred title and info, a top bar that fills as you read, body, reaction row,
// "같은 카테고리의 다른 글", author card, comments. Phones stack the same parts and open comments in the 💬 sheet.
// Only the author can open a private post.
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ChevronLeft, Lock } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, POSTS } from "@/dummy/blog";
import { blogPosts, canRead, dotDateTime, notReported } from "@/utils/blog-view";
import { blogHref, COMMENTS_ID } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useGoBack } from "@/hooks/use-go-back";
import { PostActions } from "@/components/blog/post-actions";
import { CommentList } from "@/components/blog/comment-list";

export function BlogPostPage({ id }: { id: string }) {
  const { b, phone } = useBlogCtx();
  const goBack = useGoBack(blogHref.feed);
  const post = POSTS.find((p) => p.id === id);
  const author = useUser(post?.userId ?? ME);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Arriving from 💬 on the home page (#comments): scroll down to the comments once they are on the page.
  useEffect(() => {
    if (phone || location.hash !== `#${COMMENTS_ID}`) return;
    const frame = requestAnimationFrame(() => document.getElementById(COMMENTS_ID)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [phone, id]);

  if (!canRead(post, ME)) return <p className="bl-empty is-page">글이 없거나 비공개 글이에요.</p>;
  // A post I reported stays closed to me, also by its address and right after reporting it from this page.
  if (!notReported(b.reported)(post)) {
    return (
      <div className="bl-empty is-page">
        <p>신고한 글이라 볼 수 없어요.</p>
        <button type="button" className="bl-outline" onClick={goBack}>돌아가기</button>
      </div>
    );
  }
  const others = blogPosts(post.userId, ME, post.category).filter((p) => p.id !== post.id).filter(notReported(b.reported));
  // Pictures go between paragraphs: one after each paragraph until they run out, the rest at the end.
  const body = post.body.flatMap((text, i) => [{ kind: "text" as const, text, key: `t${i}` }, ...(post.photos[i] ? [{ kind: "photo" as const, src: post.photos[i], key: `p${i}` }] : [])]);
  const rest = post.photos.slice(post.body.length);

  return (
    <article className="bl-post" aria-label={post.title}>
      <span className="bl-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden />
      {phone && (
        <header className="bl-subhead is-post">
          <button type="button" className="bl-top-icon" aria-label="뒤로" onClick={goBack}><ChevronLeft size={icon.xl} aria-hidden /></button>
          <Link to={blogHref.blog(post.userId)} className="bl-subhead-blog">{author.blogTitle}</Link>
        </header>
      )}
      <header className="bl-post-head">
        <Link className="bl-post-cat" to={blogHref.blog(post.userId, post.category)}>{post.category}</Link>
        <h1>{post.title}</h1>
        <p className="bl-post-meta">
          <Link to={blogHref.blog(post.userId)}>{author.name}</Link>
          <span aria-hidden>·</span><time dateTime={post.at}>{dotDateTime(post.at)}</time>
          {post.visibility === "private" && <><span aria-hidden>·</span><span className="bl-private"><Lock size={icon.xs} aria-hidden /> 비공개</span></>}
        </p>
      </header>
      <div className="bl-post-body">
        {[...body, ...rest.map((src, i) => ({ kind: "photo" as const, src, key: `r${i}` }))].map((part) => part.kind === "text"
          ? <p key={part.key}>{part.text}</p>
          : <img key={part.key} src={part.src} alt={`${post.title} 사진`} />)}
      </div>
      <PostActions post={post} more={post.userId !== ME} />
      {others.length > 0 && (
        <section className="bl-related" aria-label={`'${post.category}' 카테고리의 다른 글`}>
          <h2>&apos;{post.category}&apos; 카테고리의 다른 글</h2>
          <ul>{others.slice(0, 4).map((p) => <li key={p.id}><Link to={blogHref.post(p.id)}>{p.title}</Link><time dateTime={p.at}>{dotDateTime(p.at).slice(0, 13)}</time></li>)}</ul>
        </section>
      )}
      <Link className="bl-author-card" to={blogHref.blog(post.userId)}>
        <img className="bl-avatar is-cover" src={author.avatar} alt="" />
        <span><b>{author.name}</b><small>{author.intro}</small></span>
      </Link>
      {!phone && <section className="bl-post-comments" id={COMMENTS_ID} aria-label="댓글"><CommentList postId={post.id} /></section>}
    </article>
  );
}
