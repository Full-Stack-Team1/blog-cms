// 페이지 관리 · 공지 관리 · 서식 관리 (measured 2026-11-20, all empty on the measured blog): "○○ 관리 0" + [○○ 쓰기 ✎],
// toolbar ☐ · 변경 ⌄ (서식 관리: 삭제) · 검색, and the "아직 등록된 ○○가 없습니다. / 새 ○○ 쓰기" empty box.
import { Link } from "react-router-dom";
import { useState } from "react";
import { PenLine } from "lucide-react";
import { icon } from "@/ui/theme";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";

type Item = { id: string; title: string; at: string };

export function ManageSimpleList({ title, noun, items, kind }: { title: string; noun: string; items: Item[]; kind: "page" | "notice" | "template" }) {
  const [rows, setRows] = useState(items);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const write = `${blogHref.write}?type=${kind}`;
  const shown = rows.filter((r) => !q || r.title.includes(q));
  const remove = () => { setRows((rs) => rs.filter((r) => !picked.has(r.id))); setPicked(new Set()); };
  return (
    <section className="bm-page">
      <ManageHead title={title} count={rows.length} right={<Link className="bm-box-button" to={write}>{noun} 쓰기 <PenLine size={icon.sm} aria-hidden /></Link>} />
      <div className="bm-box">
        <ManageToolbar
          all={shown.length > 0 && shown.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          changeLabel={kind === "template" ? "삭제" : "변경"}
          change={[{ title: kind === "template" ? undefined : "상태 변경", items: [{ label: "삭제", onClick: remove }] }]}
          search={{ place: title, onSearch: (_f, text) => setQ(text) }}
        />
        {shown.length === 0 ? (
          <ManageEmpty text={`아직 등록된 ${noun}${kind === "template" ? "이" : "가"} 없습니다.`}>
            <Link className="bm-empty-link" to={write}>새 {noun} 쓰기</Link>
          </ManageEmpty>
        ) : (
          <ul className="bm-rows">
            {shown.map((r) => (
              <li key={r.id} className="bm-row">
                <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${r.title} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                <div className="bm-row-text"><b className="bm-row-title">{r.title}</b><p className="bm-row-meta"><span>{dashDateTime(r.at)}</span></p></div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
