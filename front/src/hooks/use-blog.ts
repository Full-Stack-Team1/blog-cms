// Screen state for the blog pages. Everything stays in this tab until the server exists (button_action.md 8절).
import { useCallback, useMemo, useState } from "react";
import type { BlogComment } from "@/dummy/blog";
import { reportKey, type BlogReport, type ReportReason, type ReportTarget } from "@/utils/blog-report";

export type ListView = "grid" | "list" | "card";
/** The ⋮ menu of one comment (mine: 삭제하기, others': 신고하기). */
export type CommentMenu = { id: string; postId: string; userId: string } | null;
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
  // 신고: what I reported in this tab, the report window being shown, and the comment ⋮ menu. These open over any sheet.
  const [reports, setReports] = useState<BlogReport[]>([]);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [commentMenu, setCommentMenu] = useState<CommentMenu>(null);

  const toggle = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  };
  const toggleLike = useCallback((postId: string) => setLiked((s) => toggle(s, postId)), []);
  const follow = useCallback((userId: string) => setFollows((s) => toggle(s, userId)), []);
  const toggleBookmark = useCallback((postId: string) => setBookmarks((s) => toggle(s, postId)), []);
  const hide = useCallback((key: string) => setHidden((s) => new Set(s).add(key)), []);
  const addComment = useCallback((postId: string, text: string, userId: string) => {
    setAdded((list) => [...list, { id: `new-${list.length + 1}`, postId, userId, text, at: new Date().toISOString(), likes: 0, replies: [] }]);
  }, []);

  const reported = useMemo<ReadonlySet<string>>(() => new Set(reports.map((r) => reportKey(r.target))), [reports]);
  /** Records the report once per thing; a reported post also leaves my feed. */
  const report = useCallback((target: ReportTarget, reason: ReportReason, detail: string) => {
    setReports((list) => (list.some((r) => reportKey(r.target) === reportKey(target)) ? list : [...list, { target, reason, detail: detail.trim(), at: new Date().toISOString() }]));
    if (target.kind === "post") setHidden((s) => new Set(s).add(target.id));
  }, []);

  return useMemo(() => ({ liked, toggleLike, added, addComment, hidden, hide, follows, follow, view, setView, sheet, setSheet, notice, say: setNotice, sideOpen, setSideOpen, bookmarks, toggleBookmark,
    reports, reported, report, reporting, setReporting, commentMenu, setCommentMenu }),
  [liked, toggleLike, added, addComment, hidden, hide, follows, follow, view, sheet, notice, sideOpen, bookmarks, toggleBookmark, reports, reported, report, reporting, commentMenu]);
}
export type BlogState = ReturnType<typeof useBlog>;
