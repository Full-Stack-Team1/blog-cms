// 댓글 관리 · 댓글 휴지통 (Tistory /manage/comments, /comments/trash, measured 2026-11-20):
// "댓글 관리 n"; toolbar ☐ · 변경 ⌄ · 보기 ⌄ (모든 댓글 보기 · 댓글 · 답글 · 문장 의견(#622); 고정·응원은 그런 기능이 없어 뺐다, #266) · "댓글 휴지통 >" · 검색.
// The trash swaps the link for "댓글 관리 >". The row layout (name · text · post · date) and the 변경 choices
// (휴지통으로 · 복구 · 영구 삭제) are ours (button_action.md 8-13).
// 문장 의견 and their replies are in the same list and trash, with the sentence they hang on.
// On the server (#266): GET /api/manage/comments?trash=&view=&q=&page= (20 a page), POST …/trash · …/restore, DELETE.
// vite dev (local sign-in) keeps the dummy comments on screen only.
import { useFirstPageOn, usePageParam } from "@/hooks/use-page-param";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENTS, ME, POSTS, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { changeManageComments, loadManageComments, type ManageCommentRow, type ManageCommentView } from "@/utils/server-data";
import { useBlogCtx } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";

type Action = "trash" | "restore" | "delete";
const VIEWS: { label: string; value: ManageCommentView }[] = [{ label: "댓글", value: "comment" }, { label: "답글", value: "reply" }, { label: "문장 의견", value: "opinion" }];
const DONE: Record<Action, string> = { trash: "휴지통으로 옮겼어요.", restore: "복구했어요.", delete: "영구 삭제했어요." };

function dummyRows(): ManageCommentRow[] {
  const mine = new Map(POSTS.filter((p) => p.userId === ME).map((p) => [p.id, p.title]));
  return COMMENTS.filter((c) => mine.has(c.postId)).flatMap((c) => [
    { id: c.id, postId: c.postId, postTitle: mine.get(c.postId) ?? "", reply: false, userId: c.userId, text: c.text, at: c.at, replyCount: c.replies.length, quote: null },
    ...c.replies.map((r) => ({ id: r.id, postId: r.postId, postTitle: mine.get(r.postId) ?? "", reply: true, userId: r.userId, text: r.text, at: r.at, replyCount: 0, quote: null })),
  ]);
}

export function ManageComments({ trash }: { trash: boolean }) {
  const { b } = useBlogCtx();
  const local = usesLocalAuth();
  const [rows, setRows] = useState<ManageCommentRow[]>(() => (local && !trash ? dummyRows() : []));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<ManageCommentView>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = usePageParam();
  const [paging, setPaging] = useState({ total: 0, pages: 1, loading: !local });
  const [again, setAgain] = useState(0);
  const sayRef = useRef(b.say);
  sayRef.current = b.say;
  const say = useCallback((text: string) => sayRef.current(text), []);
  useFirstPageOn([view, q], page, setPage);
  useEffect(() => {
    if (local) return;
    let live = true;
    setPaging((p) => ({ ...p, loading: true }));
    void loadManageComments(trash, view, q, page).then((r) => {
      if (!live) return;
      if ("error" in r) { say(r.error); setPaging((p) => ({ ...p, loading: false })); return; }
      setRows(r.items);
      setPicked(new Set());
      setPaging({ total: r.total, pages: Math.max(1, Math.ceil(r.total / r.pageSize)), loading: false });
    });
    return () => { live = false; };
  }, [local, trash, view, q, page, again, say]);

  const run = (action: Action, ids: string[]) => {
    if (ids.length === 0) { say("댓글을 골라 주세요."); return; }
    const replies = rows.filter((r) => ids.includes(r.id)).reduce((n, r) => n + r.replyCount, 0);
    if (action === "delete" && !window.confirm(`${ids.length}개를 영구 삭제할까요?${replies ? ` 딸린 답글 ${replies}개도 함께 지워져요.` : ""} 되돌릴 수 없어요.`)) return;
    if (local) { setRows((rs) => rs.filter((r) => !ids.includes(r.id))); setPicked(new Set()); return; }
    void changeManageComments(action, ids).then((err) => { say(err ?? DONE[action]); if (!err) setAgain((n) => n + 1); });
  };
  const shown = local ? rows.filter((r) => (view === "all" || (view !== "opinion" && (view === "reply") === r.reply)) && (!q || r.text.includes(q))) : rows;
  const other = trash ? blogHref.manage("comments") : blogHref.manage("comments/trash");
  return (
    <section className="bm-page">
      <ManageHead title={trash ? "댓글 휴지통" : "댓글 관리"} count={local ? shown.length : paging.total} />
      <div className="bm-box">
        <ManageToolbar
          all={shown.length > 0 && shown.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          change={[{ items: trash ? [{ label: "복구", onClick: () => run("restore", [...picked]) }, { label: "영구 삭제", onClick: () => run("delete", [...picked]) }] : [{ label: "휴지통으로 이동", onClick: () => run("trash", [...picked]) }] }]}
          view={[{ items: [{ label: "모든 댓글 보기", on: view === "all", onClick: () => setView("all") }] }, { items: VIEWS.map((v) => ({ label: v.label, on: view === v.value, onClick: () => setView(v.value) })) }]}
          extra={<Link className="bm-text-button" to={other}>{trash ? "댓글 관리" : "댓글 휴지통"} <ChevronRight size={icon.sm} aria-hidden /></Link>}
          search={{ place: "댓글 관리", onSearch: (_f, text) => setQ(text) }}
        />
        {paging.loading && shown.length === 0 ? <ManageEmpty kind="search" text="불러오는 중이에요…" />
          : shown.length === 0 ? <ManageEmpty kind="search" text={q ? "찾는 댓글이 없습니다." : trash ? "휴지통에 댓글이 없습니다." : "아직 등록된 댓글이 없습니다."} /> : (
            <ul className="bm-rows">
              {shown.map((r) => {
                const name = USERS[r.userId]?.name ?? r.userId;
                return (
                  <li key={r.id} className="bm-row">
                    <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${name}의 ${r.quote === null ? "댓글" : "의견"} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                    <div className="bm-row-text">
                      <p className="bm-row-title">{r.quote !== null && <em>{r.reply ? "의견 답글 " : "의견 "}</em>}{r.quote === null && r.reply && <em>답글 </em>}{r.text}</p>
                      {r.quote !== null && <q className="bm-row-quote">{r.quote}</q>}
                      <p className="bm-row-meta"><Link to={blogHref.blog(r.userId)}>{name}</Link><Link to={r.quote === null ? blogHref.postComments(r.postId) : blogHref.post(r.postId)}>{r.postTitle || "제목 없음"}</Link><span>{dashDateTime(r.at)}</span></p>
                    </div>
                    <div className="bm-row-actions">
                      <button type="button" className="bm-box-button" onClick={() => run(trash ? "restore" : "trash", [r.id])}>{trash ? "복구" : "삭제"}</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      {!local && paging.pages > 1 && (
        <nav className="bm-pages" aria-label="페이지">
          <button type="button" aria-label="이전 페이지" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={icon.md} aria-hidden /></button>
          {Array.from({ length: paging.pages }, (_, i) => i + 1).map((n) => (n === page
            ? <span key={n} aria-current="page">{n}</span>
            : <button key={n} type="button" className="bm-page-number" aria-label={`${n}페이지`} onClick={() => setPage(n)}>{n}</button>))}
          <button type="button" aria-label="다음 페이지" disabled={page >= paging.pages} onClick={() => setPage(page + 1)}><ChevronRight size={icon.md} aria-hidden /></button>
        </nav>
      )}
    </section>
  );
}
