// 댓글 관리 · 방명록 관리 and their 휴지통 (Tistory /manage/comments, /guestbook, /comments/trash, measured 2026-11-20):
// "댓글 관리 n"; toolbar ☐ · 변경 ⌄ · 보기 ⌄ (모든 댓글 보기 · 댓글 · 답글; 고정·응원은 그런 기능이 없어 뺐다, #266) · "댓글 휴지통 >" · 검색.
// The trash swaps the link for "댓글 관리 >". The measured blog had no comments, so the row layout (name · text · post · date)
// and the 변경 choices (휴지통으로 · 복구 · 영구 삭제) are ours (button_action.md 8-13).
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENTS, ME, POSTS, USERS } from "@/dummy/blog";
import { GUESTBOOK } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";

type Row = { id: string; userId: string; text: string; postId?: string; at: string; reply: boolean };
const VIEWS = ["댓글", "답글"] as const;

export function ManageComments({ kind, trash }: { kind: "comments" | "guestbook"; trash: boolean }) {
  const noun = kind === "comments" ? "댓글" : "방명록";
  const mine = new Set(POSTS.filter((p) => p.userId === ME).map((p) => p.id));
  const start: Row[] = trash ? [] : kind === "guestbook" ? GUESTBOOK.map((g) => ({ ...g, reply: false }))
    : COMMENTS.filter((c) => mine.has(c.postId)).flatMap((c) => [{ id: c.id, userId: c.userId, text: c.text, postId: c.postId, at: c.at, reply: false }, ...c.replies.map((r) => ({ id: r.id, userId: r.userId, text: r.text, postId: r.postId, at: r.at, reply: true }))]);
  const [rows, setRows] = useState(start);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => (!view || (view === "답글" ? r.reply : view === "댓글" ? !r.reply : false)) && (!q || r.text.includes(q)));
  const drop = () => { setRows((rs) => rs.filter((r) => !picked.has(r.id))); setPicked(new Set()); };
  const other = trash ? blogHref.manage(kind) : blogHref.manage(kind === "comments" ? "comments/trash" : "guestbook/trash");
  return (
    <section className="bm-page">
      <ManageHead title={trash ? `${noun} 휴지통` : `${noun} 관리`} count={rows.length} />
      <div className="bm-box">
        <ManageToolbar
          all={shown.length > 0 && shown.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          change={[{ items: trash ? [{ label: "복구", onClick: drop }, { label: "영구 삭제", onClick: drop }] : [{ label: "휴지통으로 이동", onClick: drop }] }]}
          view={[{ items: [{ label: `모든 ${noun} 보기`, on: !view, onClick: () => setView(null) }] }, { items: VIEWS.map((v) => ({ label: v, on: view === v, onClick: () => setView(v) })) }]}
          extra={<Link className="bm-text-button" to={other}>{trash ? `${noun} 관리` : `${noun} 휴지통`} <ChevronRight size={icon.sm} aria-hidden /></Link>}
          search={{ place: `${noun} 관리`, onSearch: (_f, text) => setQ(text) }}
        />
        {shown.length === 0 ? <ManageEmpty kind="search" text={trash ? `휴지통에 ${noun}이 없습니다.` : `아직 등록된 ${noun}이 없습니다.`} /> : (
          <ul className="bm-rows">
            {shown.map((r) => {
              const post = POSTS.find((p) => p.id === r.postId);
              return (
                <li key={r.id} className="bm-row">
                  <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${USERS[r.userId]?.name ?? r.userId}의 ${noun} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                  <div className="bm-row-text">
                    <p className="bm-row-title">{r.reply && <em>답글 </em>}{r.text}</p>
                    <p className="bm-row-meta"><span>{USERS[r.userId]?.name ?? r.userId}</span>{post && <Link to={blogHref.postComments(post.id)}>{post.title}</Link>}<span>{dashDateTime(r.at)}</span></p>
                  </div>
                  <div className="bm-row-actions">
                    <button type="button" className="bm-box-button" onClick={() => { setRows((rs) => rs.filter((x) => x.id !== r.id)); }}>{trash ? "복구" : "삭제"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
