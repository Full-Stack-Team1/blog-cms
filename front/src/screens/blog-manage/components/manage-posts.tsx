// 글 관리 (Tistory /manage/posts, measured 2026-11-20): "글 관리 n" + [글 쓰기 ✎]; toolbar ☐ · 변경 ⌄ (상태 변경 공개/비공개/보호/삭제,
// 카테고리 변경) · 보기 ⌄ (모든 글 보기, 상태별, 카테고리별) · 검색 (제목/내용/태그). Each row: ☐, title, category (accent) · author · date;
// hovering shows [수정] [삭제] [통계] and the state picker. Page numbers below. Changes stay in this tab (button_action.md 8-13).
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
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
import { categoryIdOf, changePosts, deletePosts, useServerData } from "@/utils/server-data";

type Row = { id: string; title: string; body: string; category: string; state: PostState; at: string };
const NO_CATEGORY = "카테고리 없음";
const SEARCH_FIELDS = ["제목", "내용", "태그"] as const;

export function ManagePosts() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const cats = CATEGORIES[ME] ?? [];
  const server = !usesLocalAuth();
  const version = useServerData();
  const fromPosts = () => POSTS.filter((p) => p.userId === ME).sort((a, c) => c.at.localeCompare(a.at))
    .map((p): Row => ({ id: p.id, title: p.title, body: p.body.join(" "), category: p.category, state: p.visibility === "public" ? "공개" : "비공개", at: p.at }));
  const [rows, setRows] = useState<Row[]>(fromPosts);
  // On the server the rows are my posts as last read (GET /api/blogs/:me/posts); each change re-reads them.
  useEffect(() => { if (server) setRows(fromPosts()); }, [server, version]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [state, setState] = useState<PostState | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [query, setQuery] = useState<{ field: string; q: string }>({ field: "제목", q: "" });
  const shown = useMemo(() => rows.filter((r) => (!state || r.state === state) && (!cat || (cat === NO_CATEGORY ? !r.category : r.category === cat))
    && (!query.q || (query.field === "내용" ? r.body : query.field === "태그" ? "" : r.title).includes(query.q))), [rows, state, cat, query]);
  const all = shown.length > 0 && shown.every((r) => picked.has(r.id));
  // 상태·카테고리 변경 on the server: 공개/비공개 and the category go to PATCH /api/posts/bulk; 보호 has no server value yet.
  const send = (ids: string[], change: { state?: PostState; category?: string }) => {
    if (change.state && change.state !== "공개" && change.state !== "비공개") { b.say("보호 글은 아직 서버에서 지원하지 않아요."); return; }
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
      <ManageHead title="글 관리" count={rows.length} right={<Link className="bm-box-button" to={blogHref.write}>글 쓰기 <PenLine size={icon.sm} aria-hidden /></Link>} />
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
            { title: "상태별 보기", items: [{ label: "전체", on: !state, onClick: () => setState(null) }, ...POST_STATES.map((s) => ({ label: s, on: state === s, onClick: () => setState(s) }))] },
            { title: "카테고리별 보기", items: [{ label: "카테고리 전체보기", on: !cat, onClick: () => setCat(null) }, ...[NO_CATEGORY, ...cats].map((c) => ({ label: c, on: cat === c, onClick: () => setCat(c) }))] },
          ]}
          search={{ place: "글 관리", fields: SEARCH_FIELDS, onSearch: (field, q) => setQuery({ field, q }) }}
        />
        {shown.length === 0 ? <ManageEmpty text="조건에 맞는 글이 없습니다." /> : (
          <ul className="bm-rows">
            {shown.map((r) => (
              <li key={r.id} className="bm-row">
                <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${r.title} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                <div className="bm-row-text">
                  <Link className="bm-row-title" to={blogHref.post(r.id)}>{r.title}</Link>
                  <p className="bm-row-meta"><em>{r.category || NO_CATEGORY}</em><span>{me.name}</span><span>{dashDateTime(r.at)}</span>{r.state !== "공개" && <span>{r.state}</span>}</p>
                </div>
                <div className="bm-row-actions">
                  <Link className="bm-box-button" to={server ? `${blogHref.write}?edit=${r.id}` : blogHref.write}>수정</Link>
                  <button type="button" className="bm-box-button" onClick={() => remove(new Set([r.id]))}>삭제</button>
                  <Link className="bm-box-button" to={blogHref.manage("statistics/blog")}>통계</Link>
                  <select className="bm-native-select" aria-label={`${r.title} 공개 설정`} value={r.state} onChange={(e) => (server ? send([r.id], { state: e.target.value as PostState }) : setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, state: e.target.value as PostState } : x))))}>
                    {POST_STATES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <nav className="bm-pages" aria-label="페이지">
        <button type="button" aria-label="이전 페이지" disabled><ChevronLeft size={icon.md} aria-hidden /></button>
        <span aria-current="page">1</span>
        <button type="button" aria-label="다음 페이지" disabled><ChevronRight size={icon.md} aria-hidden /></button>
      </nav>
    </section>
  );
}
