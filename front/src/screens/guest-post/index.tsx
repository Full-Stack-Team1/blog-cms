// A public post for someone who is not signed in (#357): /blog/p/<id or slug> from a search result or a shared link.
// Only the post itself is shown — title, date and body. Likes, comments, the author's blog and every other page stay
// behind sign-in, so the page offers 로그인 that comes back to this post.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { JSONContent } from "@tiptap/core";
import { api } from "@/utils/api";
import { blogHref } from "@/utils/blog-routes";
import { dotDateTime } from "@/utils/blog-view";
import { isServerId, postIdOfSlug } from "@/utils/server-data";
import type { PhotoSizes } from "@/utils/rich-doc";
import { PhotoViewerArea } from "@/components/blog/photo-viewer";
import { PostOpinions } from "@/components/blog/post-opinions";
import { LegalFooter } from "@/screens/legal/legal-footer";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

type GuestPost = { id: string; title: string; doc: JSONContent; visibility: string; publishedAt: string; photoSizes?: PhotoSizes };

/** GET /api/post-slug (a slug only) then GET /api/posts/:id. Signed out, the server gives only a published public post. */
async function loadGuestPost(key: string): Promise<GuestPost | null> {
  const id = isServerId(key) ? key : await postIdOfSlug(key);
  if (!id) return null;
  const r = await api<GuestPost>("GET", `/api/posts/${encodeURIComponent(id)}`);
  return r.ok && r.data.visibility === "public" ? r.data : null;
}

export function GuestPostPage({ id: key, next }: { id: string; next: string }) {
  const [state, setState] = useState<{ key: string; post: GuestPost | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadGuestPost(key).then((post) => { if (live) setState({ key, post }); });
    return () => { live = false; };
  }, [key]);
  const login = `${blogHref.login}?${new URLSearchParams({ next })}`;
  const post = state?.key === key ? state.post : undefined;

  return (
    <div className="lgl">
      <header className="lgl-head">
        <Link className="lg-brand lgl-brand" to={login}><BrandMark className="lg-logo" />{LOGO_WORD}</Link>
      </header>
      <main className="lgl-main">
        {/* A full screen tall while loading, so the footer is below the fold from the start and the post does not push it (Lighthouse CLS, #456). */}
        {post === undefined && <p className="bl-empty is-page is-loading">불러오는 중이에요…</p>}
        {post === null && (
          <p className="bl-empty is-page">글이 없거나 로그인해야 볼 수 있는 글이에요. <Link to={login}>로그인</Link></p>
        )}
        {post && (
          <article className="bl-post" aria-label={post.title}>
            <header className="bl-post-head">
              <h1>{post.title}</h1>
              <p className="bl-post-meta"><time dateTime={post.publishedAt}>{dotDateTime(post.publishedAt)}</time></p>
            </header>
            <PhotoViewerArea><PostOpinions postId={post.id} doc={post.doc} photoSizes={post.photoSizes} title={post.title} loginHref={login} className="bl-post-body bl-rich" /></PhotoViewerArea>
            <p className="bl-empty">공감·댓글과 다른 글은 로그인하면 볼 수 있어요. <Link to={login}>로그인</Link></p>
          </article>
        )}
      </main>
      <LegalFooter />
    </div>
  );
}
