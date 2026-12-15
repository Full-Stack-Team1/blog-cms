// Screen state for the blog pages. Everything stays in this tab until the server exists (button_action.md 8절).
import { useCallback, useMemo, useState } from "react";
import { MY_NEIGHBORS, type BlogComment } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { feedHiddenKeys, saveFeedHidden } from "@/utils/blog-settings";
import { bookmarkedOnServer, bookmarkPost, isServerId, likedOnServer, likePost, setNeighbor } from "@/utils/server-data";

export type ListView = "grid" | "list" | "card";
const BOOKMARK_ON = "북마크했어요. ☰ 북마크에서 모아 볼 수 있어요.";
const BOOKMARK_OFF = "북마크를 해제했어요.";
export type Sheet = { kind: "comments"; postId: string } | { kind: "more"; postId: string } | { kind: "category" } | null;

export function useBlog() {
  const [liked, setLiked] = useState<ReadonlySet<string>>(new Set());
  const [added, setAdded] = useState<BlogComment[]>([]);
  // 피드 숨기기 (유저 시나리오 C8): 계정에 저장된 것부터 시작하고, 숨길 때마다 PUT /api/blog/feed-hidden.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(feedHiddenKeys()));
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
  // A real post: PUT / DELETE /api/bookmarks/:postId, and the server says if I bookmarked it. Stand-in posts stay in this tab.
  const isBookmarked = useCallback((postId: string) => (!usesLocalAuth() && isServerId(postId) ? bookmarkedOnServer(postId) : bookmarks.has(postId)), [bookmarks]);
  const toggleBookmark = useCallback((postId: string) => {
    if (usesLocalAuth() || !isServerId(postId)) {
      const on = !bookmarks.has(postId);
      setBookmarks((s) => toggle(s, postId));
      setNotice(on ? BOOKMARK_ON : BOOKMARK_OFF);
      return;
    }
    const on = !bookmarkedOnServer(postId);
    void bookmarkPost(postId, on).then((err) => setNotice(err ?? (on ? BOOKMARK_ON : BOOKMARK_OFF)));
  }, [bookmarks]);
  const hide = useCallback((key: string) => {
    setHidden((s) => new Set(s).add(key));
    void saveFeedHidden(key).then((err) => { if (err) setNotice(err); });
  }, []);
  const addComment = useCallback((postId: string, text: string, userId: string) => {
    setAdded((list) => [...list, { id: `new-${list.length + 1}`, postId, userId, text, at: new Date().toISOString(), likes: 0, replies: [] }]);
  }, []);

  return useMemo(() => ({ liked, isLiked, toggleLike, added, addComment, hidden, hide, follows, follow, view, setView, sheet, setSheet, notice, say: setNotice, sideOpen, setSideOpen, bookmarks, isBookmarked, toggleBookmark }),
    [liked, isLiked, toggleLike, added, addComment, hidden, hide, follows, follow, view, sheet, notice, sideOpen, bookmarks, isBookmarked, toggleBookmark]);
}
export type BlogState = ReturnType<typeof useBlog>;
