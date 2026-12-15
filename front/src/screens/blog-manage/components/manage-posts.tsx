// 글 관리 (Tistory /manage/posts, measured 2026-11-20): "글 관리 n" + [글 쓰기 ✎]; toolbar ☐ · 변경 ⌄ (상태 변경 공개/비공개/보호/삭제,
// 카테고리 변경) · 보기 ⌄ (모든 글 보기, 상태별, 카테고리별) · 검색 (제목/내용/태그). Each row: ☐, title, category (accent) · author · date;
// hovering shows [수정] [삭제] [통계] and the state picker. Page numbers below. On the server the list is GET /api/manage/posts
// (보기·검색·정렬·페이지 there); in the vite dev mode the dummy posts are filtered here and changes stay in this tab (button_action.md 8-13).
import { useFirstPageOn, usePageParam } from "@/hooks/use-page-param";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, ME, POSTS } from "@/dummy/blog";
import { POST_STATES, type PostState } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";
import { usesLocalAuth } from "@/utils/local-auth";
import { categoryIdOf, categoryLabel, changePosts, deletePosts, loadManagePosts, useServerData, type ManageQuery } from "@/utils/server-data";
import { NO_CATEGORY } from "@/hooks/use-post-editor";

type Row = { id: string; title: string; body: string; category: string; state: PostState; at: string; locked?: boolean; scheduledAt?: string | null };
/** 보기의 상태: 공개·비공개·보호 + 예약 (A21, 예약 글은 아직 발행 전이라 상태 변경에는 없다). */
type ViewState = PostState | "예약";
const VIEW_STATES: readonly ViewState[] = [...POST_STATES, "예약"];
const SEARCH_FIELDS = ["제목", "내용", "태그"] as const;
const FIELD: Record<string, ManageQuery["field"]> = { 제목: "title", 내용: "content", 태그: "tag" };
const SORTS = [{ label: "최신순", value: "latest" }, { label: "오래된순", value: "oldest" }] as const;
type Sort = (typeof SORTS)[number]["value"];

export function ManagePosts() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const cats = CATEGORIES[ME] ?? [];
  const server = !usesLocalAuth();
  const version = useServerData();
  const fromPosts = () => POSTS.filter((p) => p.userId === ME).sort((a, c) => c.at.localeCompare(a.at))
    .map((p): Row => ({ id: p.id, title: p.title, body: p.body.join(" "), category: p.category, state: p.visibility === "public" ? "공개" : "비공개", at: p.at }));
  const [rows, setRows] = useState<Row[]>(server ? [] : fromPosts);
  // b.say is a new function each render; the list is read again only when a filter or the data changes.
  const sayRef = useRef(b.say);
  sayRef.current = b.say;
  const say = useCallback((text: string) => sayRef.current(text), []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [state, setState] = useState<ViewState | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [query, setQuery] = useState<{ field: string; q: string }>({ field: "제목", q: "" });
  const [sort, setSort] = useState<Sort>("latest");
  const [page, setPage] = usePageParam();
  const [paging, setPaging] = useState({ total: 0, pages: 1, loading: server });
  // A new filter starts again from page 1.
  useFirstPageOn([state, cat, query, sort], page, setPage);
  // On the server: the page the filters ask for (GET /api/manage/posts). Each change (version) reads it again.
  useEffect(() => {
    if (!server) return;
    const category = !cat ? undefined : cat === NO_CATEGORY ? "none" : categoryIdOf(cat) ?? undefined;
    let live = true;
    setPaging((p) => ({ ...p, loading: true }));
    void loadManagePosts({ state: state === "공개" ? "public" : state === "비공개" ? "private" : state === "보호" ? "protected" : state === "예약" ? "scheduled" : "all", category, field: FIELD[query.field] ?? "title", q: query.q, sort, page }).then((r) => {
      if (!live) return;
      if ("error" in r) { say(r.error); setPaging((p) => ({ ...p, loading: false })); return; }
      setRows(r.items.map((i): Row => ({ id: i.id, title: i.title, body: "", category: categoryLabel(i.categoryId), state: i.visibility === "public" ? "공개" : i.visibility === "protected" ? "보호" : "비공개", at: i.publishAt ?? i.publishedAt, locked: i.adminLocked, scheduledAt: i.publishAt ?? null })));
      setPaging({ total: r.total, pages: Math.max(1, Math.ceil(r.total / r.pageSize)), loading: false });
      setPicked(new Set());
      // A page emptied by a delete goes back one.
      if (r.items.length === 0 && page > 1) setPage(page - 1, { replace: true });
    });
    return () => { live = false; };
  }, [server, state, cat, query, sort, page, version, say, setPage]);
  const shown = useMemo(() => server ? rows : rows.filter((r) => (!state || r.state === state) && (!cat || (cat === NO_CATEGORY ? !r.category : r.category === cat))
    && (!query.q || (query.field === "내용" ? r.body : query.field === "태그" ? "" : r.title).includes(query.q)))
    .sort((a, c) => (sort === "latest" ? c.at.localeCompare(a.at) : a.at.localeCompare(c.at))), [server, rows, state, cat, query, sort]);
  const all = shown.length > 0 && shown.every((r) => picked.has(r.id));
  // 상태·카테고리 변경 on the server: 공개/비공개 and the category go to PATCH /api/posts/bulk. 보호 needs a password per post,
  // so the server does not take it in bulk (#254): it is set in the 발행 window of each post.
  const send = (ids: string[], change: { state?: PostState; category?: string }) => {
    if (change.state && change.state !== "공개" && change.state !== "비공개") { b.say("보호 글은 글마다 비밀번호가 필요해요. 글 수정의 발행 창에서 바꿔 주세요."); return; }
    const body = change.state ? { visibility: change.state === "공개" ? "public" as const : "private" as const }
      : { categoryId: change.category === NO_CATEGORY || !change.category ? null : categoryIdOf(change.category) };
    void changePosts(ids, body).then((err) => { b.say(err ?? "바꿨어요."); if (!err) setPicked(new Set()); });
  };
  const apply = (fn: (r: Row) => Row | null) => {
    setRows((rs) => rs.flatMap((r) => (picked.has(r.id) ? (fn(r) ?? []) : [r])));
    setPicked(new Set());
  };
  const remove = (ids: Set<string>) => {
    if (!window.confirm("선택한 글을 삭제하시겠습니까?")) return;
    if (server) { void deletePosts([...ids]).then((err) => { b.say(err ?? "삭제했어요."); if (!err) setPicked(new Set()); }); return; }
    setRows((rs) => rs.filter((r) => !ids.has(r.id)));
    setPicked(new Set());
    b.say("삭제했어요. 이 탭에서만 바뀌었어요 (button_action.md 8-13)");
  };
  return (
    <section className="bm-page">
      <ManageHead title="글 관리" count={server ? paging.total : rows.length} right={<Link className="bm-box-button" to={blogHref.write}>글 쓰기 <PenLine size={icon.sm} aria-hidden /></Link>} />
      <div className="bm-box">
        <ManageToolbar
          all={all} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          change={[
            { title: "상태 변경", items: [...POST_STATES.map((s) => ({ label: s, onClick: () => (server ? send([...picked], { state: s }) : apply((r) => ({ ...r, state: s }))) })), { label: "삭제", onClick: () => remove(picked) }] },
            { title: "카테고리 변경", items: [NO_CATEGORY, ...cats].map((c) => ({ label: c, onClick: () => (server ? send([...picked], { category: c }) : apply((r) => ({ ...r, category: c === NO_CATEGORY ? "" : c }))) })) },
          ]}
          view={[
            { items: [{ label: "모든 글 보기", onClick: () => { setState(null); setCat(null); } }] },
            { title: "상태별 보기", items: [{ label: "전체", on: !state, onClick: () => setState(null) }, ...VIEW_STATES.map((s) => ({ label: s, on: state === s, onClick: () => setState(s) }))] },
            { title: "카테고리별 보기", items: [{ label: "카테고리 전체보기", on: !cat, onClick: () => setCat(null) }, ...[NO_CATEGORY, ...cats].map((c) => ({ label: c, on: cat === c, onClick: () => setCat(c) }))] },
            { title: "정렬", items: SORTS.map((o) => ({ label: o.label, on: sort === o.value, onClick: () => setSort(o.value) })) },
          ]}
          search={{ place: "글 관리", fields: SEARCH_FIELDS, onSearch: (field, q) => setQuery({ field, q }) }}
        />
        {paging.loading && shown.length === 0 ? <ManageEmpty text="불러오는 중이에요…" /> : shown.length === 0 ? <ManageEmpty text="조건에 맞는 글이 없습니다." /> : (
          <ul className="bm-rows">
            {shown.map((r) => (
              <li key={r.id} className="bm-row">
                <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${r.title} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                <div className="bm-row-text">
                  <Link className="bm-row-title" to={blogHref.post(r.id)}>{r.title}</Link>
                  <p className="bm-row-meta"><em>{r.category || NO_CATEGORY}</em><span>{me.name}</span><span>{dashDateTime(r.at)}</span>{r.scheduledAt ? <span>예약 발행</span> : r.state !== "공개" && <span>{r.state}</span>}{r.locked && <span>관리자 잠금</span>}</p>
                </div>
                <div className="bm-row-actions">
                  <Link className="bm-box-button" to={server ? `${blogHref.write}?edit=${r.id}` : blogHref.write}>수정</Link>
                  <button type="button" className="bm-box-button" onClick={() => remove(new Set([r.id]))}>삭제</button>
                  <Link className="bm-box-button" to={blogHref.manage("statistics/blog")}>통계</Link>
                  {!r.scheduledAt && <select className="bm-native-select" aria-label={`${r.title} 공개 설정`} value={r.state} onChange={(e) => (server ? send([r.id], { state: e.target.value as PostState }) : setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, state: e.target.value as PostState } : x))))}>
                    {POST_STATES.map((s) => <option key={s}>{s}</option>)}
                  </select>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <nav className="bm-pages" aria-label="페이지">
        <button type="button" aria-label="이전 페이지" disabled={!server || page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={icon.md} aria-hidden /></button>
        {Array.from({ length: server ? paging.pages : 1 }, (_, i) => i + 1).map((n) => (n === page
          ? <span key={n} aria-current="page">{n}</span>
          : <button key={n} type="button" className="bm-page-number" aria-label={`${n}페이지`} onClick={() => setPage(n)}>{n}</button>))}
        <button type="button" aria-label="다음 페이지" disabled={!server || page >= paging.pages} onClick={() => setPage(page + 1)}><ChevronRight size={icon.md} aria-hidden /></button>
      </nav>
    </section>
  );
}
