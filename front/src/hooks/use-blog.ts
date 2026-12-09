// Screen state for the blog pages. Everything stays in this tab until the server exists (button_action.md 8절).
import { useCallback, useMemo, useState } from "react";
import { MY_NEIGHBORS, type BlogComment } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { isServerId, likedOnServer, likePost, setNeighbor } from "@/utils/server-data";

export type ListView = "grid" | "list" | "card";
export type Sheet = { kind: "comments"; postId: string } | { kind: "more"; postId: string } | { kind: "category" } | null;

export function useBlog() {
  const [liked, setLiked] = useState<ReadonlySet<string>>(new Set());
  const [added, setAdded] = useState<BlogComment[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [follows, setFollows] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<ListView>("card");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [notice, setNotice] = useState("");
  // Wide screens: the personal-blog sidebar folds to a thin rail (user 2026-11-20). Kept while moving between blog pages.
  const [sideOpen, setSideOpen] = useState(true);
  // Bookmarked post ids in the order they were added (Set keeps insertion order).
  const [bookmarks, setBookmarks] = useState<ReadonlySet<string>>(new Set());

  const toggle = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  };
  // A real post: POST / DELETE /api/posts/:id/like, and the server says if I liked it (isLiked). Stand-in posts stay in this tab.
  const toggleLike = useCallback((postId: string) => {
    if (usesLocalAuth() || !isServerId(postId)) { setLiked((s) => toggle(s, postId)); return; }
    void likePost(postId, !likedOnServer(postId)).then((err) => { if (err) setNotice(err); });
  }, []);
  const isLiked = useCallback((postId: string) => (!usesLocalAuth() && isServerId(postId) ? likedOnServer(postId) : liked.has(postId)), [liked]);
  // A real member: POST / DELETE /api/neighbors/:id, and MY_NEIGHBORS says who my neighbors are. Stand-in people stay in this tab.
  const follow = useCallback((userId: string) => {
    if (usesLocalAuth() || !isServerId(userId)) { setFollows((s) => toggle(s, userId)); return; }
    const on = !MY_NEIGHBORS.some((n) => n.userId === userId);
    void setNeighbor(userId, on).then((err) => setNotice(err ?? (on ? "이웃으로 추가했어요." : "이웃을 끊었어요.")));
  }, []);
  const toggleBookmark = useCallback((postId: string) => setBookmarks((s) => toggle(s, postId)), []);
  const hide = useCallback((key: string) => setHidden((s) => new Set(s).add(key)), []);
  const addComment = useCallback((postId: string, text: string, userId: string) => {
    setAdded((list) => [...list, { id: `new-${list.length + 1}`, postId, userId, text, at: new Date().toISOString(), likes: 0, replies: [] }]);
  }, []);

  return useMemo(() => ({ liked, isLiked, toggleLike, added, addComment, hidden, hide, follows, follow, view, setView, sheet, setSheet, notice, say: setNotice, sideOpen, setSideOpen, bookmarks, toggleBookmark }),
    [liked, isLiked, toggleLike, added, addComment, hidden, hide, follows, follow, view, sheet, notice, sideOpen, bookmarks, toggleBookmark]);
}
export type BlogState = ReturnType<typeof useBlog>;
