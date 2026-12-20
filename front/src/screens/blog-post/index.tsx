// One post. Wide screens follow the Tistory post page: centred title and info, a top bar that fills as you read, body, reaction row,
// "같은 카테고리의 다른 글", author card, comments. Phones stack the same parts and open comments in the 💬 sheet.
// Only the author can open a private post.
import { Link, useLocation } from "react-router-dom";
import { Suspense, useEffect, useState, type ClipboardEvent } from "react";
import { ChevronLeft, Lock, Paperclip } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, POSTS } from "@/dummy/blog";
import { blogPosts, canRead, dotDateTime, fileSize } from "@/utils/blog-view";
import { blogHref, COMMENTS_ID, idOfKnownSlug, postKeyOf } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useGoBack } from "@/hooks/use-go-back";
import { categoryNoticeOf, isServerId, loadComments, loadPost, loadProfile, postIdOfSlug, PROTECTED, recordRead, serverUser, useServerData, relockPost } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { restoredVisit } from "@/hooks/use-scroll-memory";
import { PostActions } from "@/components/blog/post-actions";
import { CommentList } from "@/components/blog/comment-list";
import { tagHref } from "@/components/blog/tag-list";
import { PostOpinions } from "@/components/blog/post-opinions";
import { PhotoViewerArea, ZoomPhoto } from "@/components/blog/photo-viewer";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { later } from "@/utils/later";
import { ProtectedGate } from "./components/protected-gate";

const CategoryNoticeAlert = later(() => import("./components/category-notice-alert").then((m) => m.CategoryNoticeAlert));

/**
 * /blog/p/<id or slug> (#353). An id opens at once; on the server a slug (sitemap.xml, shared links) is first turned
 * into its post id, and the address keeps the slug. A slug no post has shows the same "no post" line as a missing id.
 * A post opened by its id gets its slug address in the address bar once the post is read (명세 (3)-필수2), so a copied
 * address is the slug one; a slug the screen already knows (lists carry it) opens at once.
 */
export function BlogPostPage({ id: key }: { id: string }) {
  const known = idOfKnownSlug(key);
  const direct = isServerId(key) || usesLocalAuth() || known !== undefined;
  const [found, setFound] = useState<{ key: string; id: string | null } | null>(null);
  useEffect(() => {
    if (direct) return;
    let live = true;
    postIdOfSlug(key).then((id) => { if (live) setFound({ key, id }); });
    return () => { live = false; };
  }, [key, direct]);
  if (direct) return <PostView id={known ?? key} />;
  if (found?.key !== key) return <p className="bl-empty is-page">불러오는 중이에요…</p>;
  return <PostView id={found.id ?? key} />;
}

function PostView({ id }: { id: string }) {
  const { phone, b: { setSheet, say } } = useBlogCtx();
  const goBack = useGoBack(blogHref.feed);
  useServerData();
  // A real post: its whole text and its comments from the server (the list only had the first lines).
  const [loading, setLoading] = useState(isServerId(id));
  useEffect(() => {
    if (!isServerId(id)) return;
    let live = true;
    setLoading(true);
    Promise.all([loadPost(id), loadComments(id)]).finally(() => {
      if (!live) return;
      setLoading(false);
      // /blog/p/<id> → /blog/p/<slug> in place (no new history entry, no reload); the router reads it on Back/Forward.
      const slugPath = blogHref.post(id);
      if (postKeyOf(id) !== id && window.location.pathname !== slugPath) window.history.replaceState(window.history.state, "", `${slugPath}${window.location.search}${window.location.hash}`);
    });
    // 통계: one read each time a real post is opened (not in vite dev).
    if (!usesLocalAuth()) recordRead(id);
    return () => { live = false; relockPost(id); };
  }, [id]);
  const post = POSTS.find((p) => p.id === id);
  const author = useUser(post?.userId ?? ME);
  // The author's 콘텐츠 공유 설정 (contentShare) comes with their blog profile (유저 시나리오 B 서체·공유 문제 1).
  const authorId = post?.userId;
  useEffect(() => {
    if (authorId && !usesLocalAuth() && isServerId(id)) void loadProfile(serverUser(authorId));
  }, [authorId, id]);
  const { key: visit, hash } = useLocation();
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
  // Back/Forward to such an address keeps the position that visit was left at instead (hooks/use-scroll-memory.ts).
  useEffect(() => {
    if (hash !== `#${COMMENTS_ID}` || restoredVisit(visit)) return;
    // Phones have no comment list under the post: open the comment sheet instead (댓글 모음에서 온 경우, 유저 시나리오 B 댓글 모음 문제 1).
    if (phone) { setSheet({ kind: "comments", postId: id }); return; }
    const frame = requestAnimationFrame(() => document.getElementById(COMMENTS_ID)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [phone, id, visit, hash, setSheet]);

  if (loading && !post) return <p className="bl-empty is-page">불러오는 중이에요…</p>;
  // 보호 글 of someone else (#254): its title and a password box until it is opened.
  const locked = PROTECTED.get(id);
  if (locked && !post) return <ProtectedGate id={id} title={locked.title} publishedAt={locked.publishedAt} />;
  if (!canRead(post, ME)) return <p className="bl-empty is-page">글이 없거나 비공개 글이에요.</p>;
  const others = blogPosts(post.userId, ME, post.category).filter((p) => p.id !== post.id);
  // 콘텐츠 공유 설정 of the author: 오른쪽 버튼 금지 (not on my own posts), 자동 출처 (copied text gets the post address).
  const share = author.contentShare;
  const noRightClick = !!share?.noRightClick && post.userId !== ME;
  const withSource = !!share?.source && post.userId !== ME;
  const copyWithSource = (e: ClipboardEvent) => {
    const picked = window.getSelection()?.toString() ?? "";
    if (!picked.trim()) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", `${picked}\n\n출처: ${author.blogTitle} ${window.location.origin}${blogHref.post(post.id)}`);
  };
  // Pictures go between paragraphs: one after each paragraph until they run out, the rest at the end.
  const body = post.body.flatMap((text, i) => [{ kind: "text" as const, text, key: `t${i}` }, ...(post.photos[i] ? [{ kind: "photo" as const, src: post.photos[i], key: `p${i}` }] : [])]);
  const rest = post.photos.slice(post.body.length);

  const notice = categoryNoticeOf(post.id);

  return (
    <article className="bl-post" aria-label={post.title} onContextMenu={noRightClick ? (e) => e.preventDefault() : undefined} onCopy={withSource ? copyWithSource : undefined}>
      <span className="bl-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden />
      {phone && (
        <header className="bl-subhead is-post">
          <button type="button" className="bl-top-icon" aria-label="뒤로" onClick={goBack}><ChevronLeft size={icon.xl} aria-hidden /></button>
          <Link to={blogHref.blog(post.userId)} className="bl-subhead-blog">{author.blogTitle}</Link>
        </header>
      )}
      <header className="bl-post-head">
        <Link className="bl-post-cat" to={blogHref.blog(post.userId, post.category)}>{post.category}</Link>
        {post.isNotice && <span className="bl-post-notice">공지</span>}
        <h1>{post.title}</h1>
        <p className="bl-post-meta">
          <Link to={blogHref.blog(post.userId)}>{author.name}</Link>
          <span aria-hidden>·</span><time dateTime={post.at}>{dotDateTime(post.at)}</time>
          {post.visibility === "private" && <><span aria-hidden>·</span><span className="bl-private"><Lock size={icon.xs} aria-hidden /> 비공개</span></>}
        </p>
      </header>
      {/* 단락 앞뒤 공백 (콘텐츠 설정, A20): 문단 사이를 넓힌다. */}
      <PhotoViewerArea>
      {post.doc && isServerId(post.id) && !usesLocalAuth() ? <PostOpinions key={post.id} postId={post.id} doc={post.doc} photoSizes={post.photoSizes} title={post.title} say={say} className={`bl-post-body bl-rich${share?.paragraphSpace ? " is-spaced" : ""}`} />
      : post.doc ? <RichDocView doc={post.doc} title={post.title} className={`bl-post-body bl-rich${share?.paragraphSpace ? " is-spaced" : ""}`} /> : <div className={`bl-post-body${share?.paragraphSpace ? " is-spaced" : ""}`}>
        {[...body, ...rest.map((src, i) => ({ kind: "photo" as const, src, key: `r${i}` }))].map((part, i) => part.kind === "text"
          ? <p key={part.key}>{part.text}</p>
          : <ZoomPhoto key={part.key} src={part.src} alt={`${post.title} 사진`} loading={i === 0 ? undefined : "lazy"} />)}
      </div>}
      </PhotoViewerArea>
      {share?.ccl && <p className="bl-post-ccl">이 글은 저작자 표시(CC BY) 조건으로 이용할 수 있어요. 출처를 밝혀 주세요.</p>}
      {post.files && post.files.length > 0 && (
        <section className="bl-post-files" aria-label="첨부파일">
          <h2>첨부파일 {post.files.length}</h2>
          <ul>{post.files.map((f) => (
            <li key={f.id}><a href={`/api/media/${encodeURIComponent(f.id)}/download`} download={f.name}><Paperclip size={icon.sm} aria-hidden />{f.name}</a><small>{fileSize(f.size)}</small></li>
          ))}</ul>
        </section>
      )}
      {/* 이 글의 태그: 누르면 글쓴이 블로그에서 그 태그의 글만 보인다 (명세 (1)-필수2 태그 연결). */}
      {post.tags && post.tags.length > 0 && (
        <ul className="bl-post-tags" aria-label="이 글의 태그">
          {post.tags.map((t) => <li key={t}><Link to={tagHref(post.userId, t)}>#{t}</Link></li>)}
        </ul>
      )}
      {/* ⋯ on every post: mine opens 수정하기·삭제하기, others' 숨기기·신고하기 (more-sheet.tsx, 8-4). */}
      <PostActions post={post} />
      {others.length > 0 && (
        <section className="bl-related" aria-label={`'${post.category}' 카테고리의 다른 글`}>
          <h2>&apos;{post.category}&apos; 카테고리의 다른 글</h2>
          <ul>{others.slice(0, 4).map((p) => <li key={p.id}><Link to={blogHref.post(p.id)}>{p.title}</Link><time dateTime={p.at}>{dotDateTime(p.at).slice(0, 13)}</time></li>)}</ul>
        </section>
      )}
      <Link className="bl-author-card" to={blogHref.blog(post.userId)}>
        <img className="bl-avatar is-cover" src={author.avatar} alt="" loading="lazy" />
        <span><b>{author.name}</b><small>{author.intro}</small></span>
      </Link>
      {!phone && <section className="bl-post-comments" id={COMMENTS_ID} aria-label="댓글"><CommentList postId={post.id} /></section>}
      {notice && <Suspense fallback={null}><CategoryNoticeAlert id={post.id} notice={notice} /></Suspense>}
    </article>
  );
}
