// 글 휴지통 (/blog/manage/posts/trash, 약관 제9조): 지운 글·공지·페이지가 30일 동안 남고, 고른 글을 [복구]로 되살린다.
// 제목을 누르면 지운 글의 내용을 읽고 거기서도 되살린다(trash-post-dialog.tsx, 팀장 2026-12-15).
// 줄 오른쪽 휴지통 아이콘은 확인 창(purge-post-alert.tsx)을 거쳐 바로 완전 삭제한다(팀장 2026-12-15).
// 30일이 지나면 서버의 1시간 작업이 완전히 지운다. 민성 님 유저 시나리오 A "글 삭제와 휴지통"에서 찾은 후보(복구·휴지통 화면이 없었음).
// Server: GET /api/manage/trash?page=&q=, GET /api/manage/trash/:id, POST /api/manage/trash/restore { ids }, DELETE /api/manage/trash { ids }. vite dev has no trash.
import { useCallback, useEffect, useRef, useState } from "react";
import { useFirstPageOn, usePageParam } from "@/hooks/use-page-param";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { dashDateTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadPostTrash, restorePosts, type PostTrashRow } from "@/utils/server-data";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";
import { PurgePostAlert } from "./purge-post-alert";
import { TrashPostDialog } from "./trash-post-dialog";

const KIND_LABEL: Record<PostTrashRow["kind"], string> = { post: "글", notice: "공지", page: "페이지" };

export function ManagePostTrash() {
  const { b } = useBlogCtx();
  const server = !usesLocalAuth();
  const [rows, setRows] = useState<PostTrashRow[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<PostTrashRow | null>(null);
  const [purging, setPurging] = useState<PostTrashRow | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = usePageParam();
  const [paging, setPaging] = useState({ total: 0, pages: 1, loading: server });
  const [again, setAgain] = useState(0);
  const sayRef = useRef(b.say);
  sayRef.current = b.say;
  const say = useCallback((text: string) => sayRef.current(text), []);
  useFirstPageOn([q], page, setPage);
  useEffect(() => {
    if (!server) return;
    let live = true;
    setPaging((p) => ({ ...p, loading: true }));
    void loadPostTrash(page, q).then((r) => {
      if (!live) return;
      if ("error" in r) { say(r.error); setPaging((p) => ({ ...p, loading: false })); return; }
      setRows(r.items);
      setPicked(new Set());
      setPaging({ total: r.total, pages: Math.max(1, Math.ceil(r.total / r.pageSize)), loading: false });
    });
    return () => { live = false; };
  }, [server, page, q, again, say]);
  const restore = () => {
    if (picked.size === 0) return;
    void restorePosts([...picked]).then((err) => {
      say(err ?? `${picked.size}개를 되살렸어요.`);
      setAgain((n) => n + 1);
    });
  };
  return (
    <section className="bm-page">
      <ManageHead title="글 휴지통" count={paging.total} />
      <p className="bm-lead">지운 글은 30일 동안 여기에 남고, 그 안에는 되살릴 수 있어요. 30일이 지나면 사진과 함께 완전히 지워져요.</p>
      <div className="bm-box">
        <ManageToolbar
          all={rows.length > 0 && rows.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(rows.map((r) => r.id)) : new Set())}
          changeLabel="복구"
          change={[{ items: [{ label: "복구", onClick: restore }] }]}
          search={{ place: "글 휴지통", onSearch: (_f, text) => setQ(text) }}
        />
        {paging.loading && rows.length === 0 ? <ManageEmpty text="불러오는 중이에요…" /> : rows.length === 0 ? (
          <ManageEmpty text={q ? `"${q}"에 맞는 지운 글이 없습니다.` : "휴지통이 비어 있습니다."} />
        ) : (
          <ul className="bm-rows">
            {rows.map((r) => (
              <li key={r.id} className="bm-row">
                <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${r.title} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                <div className="bm-row-text">
                  <button type="button" className="bm-row-title bm-row-open" onClick={() => setOpen(r)}>{r.title || "제목 없음"}</button>
                  <p className="bm-row-meta"><span>{KIND_LABEL[r.kind]}</span><span>지운 때 {dashDateTime(r.deletedAt)}</span><span>완전 삭제 {dashDateTime(r.purgeAt)}</span></p>
                </div>
                <button type="button" className="bm-icon-button bm-purge" aria-label={`${r.title || "제목 없음"} 완전 삭제`} title="완전 삭제" onClick={() => setPurging(r)}><Trash2 size={icon.lg} aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && (
        <TrashPostDialog
          row={open} onClose={() => setOpen(null)}
          onRestored={() => { setOpen(null); say("글을 되살렸어요."); setAgain((n) => n + 1); }}
        />
      )}
      {purging && (
        <PurgePostAlert
          row={purging} onClose={() => setPurging(null)}
          onPurged={() => {
            setPurging(null);
            say("글을 완전히 지웠어요.");
            if (rows.length === 1 && page > 1) setPage(page - 1); else setAgain((n) => n + 1);
          }}
        />
      )}
      {paging.pages > 1 && (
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
