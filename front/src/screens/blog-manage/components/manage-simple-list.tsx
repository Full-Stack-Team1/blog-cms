// 페이지 관리 · 공지 관리 · 서식 관리 (measured 2026-11-20, all empty on the measured blog): "○○ 관리 0" + [○○ 쓰기 ✎],
// toolbar ☐ · 변경 ⌄ (서식 관리: 삭제) · 검색, and the "아직 등록된 ○○가 없습니다. / 새 ○○ 쓰기" empty box.
// On the server (#317): GET /api/manage/notices|pages|templates?page=&q= (20 a page), 삭제 = DELETE the same address —
// notices and pages go to the trash (휴지통), templates are deleted for good. vite dev keeps the stand-in rows.
import { useFirstPageOn, usePageParam } from "@/hooks/use-page-param";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { deleteManageKind, loadManageKind, type ManageKind } from "@/utils/server-data";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";

type Item = { id: string; title: string; at: string };

export function ManageSimpleList({ title, noun, items, kind }: { title: string; noun: string; items: Item[]; kind: ManageKind }) {
  const { b } = useBlogCtx();
  const server = !usesLocalAuth();
  const [rows, setRows] = useState(server ? [] : items);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [page, setPage] = usePageParam();
  const [paging, setPaging] = useState({ total: 0, pages: 1, loading: server });
  const [again, setAgain] = useState(0);
  const sayRef = useRef(b.say);
  sayRef.current = b.say;
  const say = useCallback((text: string) => sayRef.current(text), []);
  const write = `${blogHref.write}?type=${kind}`;
  useFirstPageOn([q], page, setPage);
  useEffect(() => {
    if (!server) return;
    let live = true;
    setPaging((p) => ({ ...p, loading: true }));
    void loadManageKind(kind, page, q).then((r) => {
      if (!live) return;
      if ("error" in r) { say(r.error); setPaging((p) => ({ ...p, loading: false })); return; }
      setRows(r.items);
      setPicked(new Set());
      setPaging({ total: r.total, pages: Math.max(1, Math.ceil(r.total / r.pageSize)), loading: false });
    });
    return () => { live = false; };
  }, [server, kind, page, q, again, say]);
  const shown = server ? rows : rows.filter((r) => !q || r.title.includes(q));
  const remove = () => {
    if (picked.size === 0) return;
    if (!server) { setRows((rs) => rs.filter((r) => !picked.has(r.id))); setPicked(new Set()); return; }
    const gone = kind === "template" ? "영구 삭제돼요" : "휴지통으로 옮겨져요";
    if (!window.confirm(`${noun} ${picked.size}개를 삭제할까요? ${gone}.`)) return;
    void deleteManageKind(kind, [...picked]).then((err) => {
      say(err ?? `${noun}${kind === "template" ? "을" : "를"} 삭제했어요.`);
      setAgain((n) => n + 1);
    });
  };
  return (
    <section className="bm-page">
      <ManageHead title={title} count={server ? paging.total : rows.length} right={<Link className="bm-box-button" to={write}>{noun} 쓰기 <PenLine size={icon.sm} aria-hidden /></Link>} />
      <div className="bm-box">
        <ManageToolbar
          all={shown.length > 0 && shown.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          changeLabel={kind === "template" ? "삭제" : "변경"}
          change={[{ title: kind === "template" ? undefined : "상태 변경", items: [{ label: "삭제", onClick: remove }] }]}
          search={{ place: title, onSearch: (_f, text) => setQ(text) }}
        />
        {paging.loading && shown.length === 0 ? <ManageEmpty text="불러오는 중이에요…" /> : shown.length === 0 ? (
          <ManageEmpty text={q ? `"${q}"에 맞는 ${noun}${kind === "template" ? "이" : "가"} 없습니다.` : `아직 등록된 ${noun}${kind === "template" ? "이" : "가"} 없습니다.`}>
            <Link className="bm-empty-link" to={write}>새 {noun} 쓰기</Link>
          </ManageEmpty>
        ) : (
          <ul className="bm-rows">
            {shown.map((r) => (
              <li key={r.id} className="bm-row">
                <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${r.title} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                <div className="bm-row-text">
                  {server && kind !== "template"
                    ? <Link className="bm-row-title" to={blogHref.post(r.id)}>{r.title || "제목 없음"}</Link>
                    : <b className="bm-row-title">{r.title || "제목 없음"}</b>}
                  <p className="bm-row-meta"><span>{kind === "template" ? `저장 ${dashDateTime(r.at)}` : dashDateTime(r.at)}</span></p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {server && paging.pages > 1 && (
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
