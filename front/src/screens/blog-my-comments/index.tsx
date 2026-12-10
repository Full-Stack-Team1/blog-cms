// The 💬 button on my blog cover (댓글 모음, button_action.md 8-5): comments others left on my posts, newest first.
// Each goes to its post's comments. On the server: GET /api/me/comments?cursor= (#263, 20 a page, [더 보기]).
// vite dev (local sign-in) keeps the dummy comments.
import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { COMMENTS, ME, POSTS, USERS } from "@/dummy/blog";
import { dotDateTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadMyPostComments, type MyPostCommentRow } from "@/utils/server-data";
import { useBlogCtx } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";

export function MyComments() {
  const { b } = useBlogCtx();
  const local = usesLocalAuth();
  const [server, setServer] = useState<MyPostCommentRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(!local);
  const sayRef = useRef(b.say);
  sayRef.current = b.say;
  const load = useCallback((cursor: string | null) => {
    setLoading(true);
    void loadMyPostComments(cursor).then((r) => {
      setLoading(false);
      if ("error" in r) { sayRef.current(r.error); return; }
      setServer((rs) => (cursor ? [...rs, ...r.items.filter((c) => !rs.some((x) => x.id === c.id))] : r.items));
      setNext(r.nextCursor);
    });
  }, []);
  useEffect(() => { if (!local) load(null); }, [local, load]);

  const mine = new Map(POSTS.filter((p) => p.userId === ME).map((p) => [p.id, p.title]));
  const list: MyPostCommentRow[] = local
    ? [...COMMENTS, ...b.added].flatMap((c) => [c, ...c.replies]).filter((c) => mine.has(c.postId) && c.userId !== ME)
      .sort((a, c) => c.at.localeCompare(a.at))
      .map((c) => ({ id: c.id, postId: c.postId, postTitle: mine.get(c.postId) ?? "", userId: c.userId, text: c.text, at: c.at }))
    : server;
  return (
    <div className="bl-subpage">
      <PageHead title="댓글" />
      <ul className="bl-notice-list">
        {list.length === 0 && <li className="bl-empty">{loading ? "불러오는 중이에요…" : "아직 받은 댓글이 없어요."}</li>}
        {list.map((c) => {
          const u = USERS[c.userId];
          return (
            <li key={c.id}>
              <Link to={blogHref.postComments(c.postId)}>
                <img className="bl-avatar is-row" src={u?.avatar} alt="" loading="lazy" />
                <span><b>{u?.name ?? "알 수 없음"}</b> {c.text}<small>{c.postTitle || "제목 없음"} · {dotDateTime(c.at)}</small></span>
              </Link>
            </li>
          );
        })}
      </ul>
      {!local && next && <button type="button" className="bl-outline bl-more" disabled={loading} onClick={() => load(next)}>{loading ? "불러오는 중…" : "더 보기"}</button>}
    </div>
  );
}
