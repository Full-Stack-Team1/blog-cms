// Grey bar on top of a 관리 list (글 관리 · 댓글 관리 …): [☐ 전체] [변경 ⌄] on the left; [보기 ⌄], extra links and [검색 🔍]
// on the right. 검색 swaps the bar for a search row: field picker (제목 · 내용 · 태그), "○○에서 검색합니다." box, 🔍 and 닫기.
import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { ManageDropdown, type DropGroup } from "./manage-dropdown";
import { ManageSelect } from "./manage-select";

export function ManageToolbar({ all, onAll, picked, change, changeLabel = "변경", view, extra, search }: {
  all: boolean; onAll: (on: boolean) => void;
  /** How many rows are checked; 변경 opens only when some are. */
  picked: number;
  change: DropGroup[]; changeLabel?: string; view?: DropGroup[]; extra?: ReactNode;
  search?: { place: string; fields?: readonly string[]; onSearch: (field: string, q: string) => void };
}) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState(search?.fields?.[0] ?? "");
  const [q, setQ] = useState("");
  if (open && search) {
    return (
      <form className="bm-toolbar is-search" role="search" onSubmit={(e) => { e.preventDefault(); search.onSearch(field, q.trim()); }}>
        {search.fields && <ManageSelect label="검색 항목" value={field} options={search.fields} onChange={setField} />}
        <input value={q} placeholder={`${search.place}에서 검색합니다.`} aria-label={`${search.place} 검색어`} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="bm-icon-button" aria-label="검색"><Search size={icon.lg} aria-hidden /></button>
        <button type="button" className="bm-text-button" onClick={() => { setOpen(false); setQ(""); search.onSearch(field, ""); }}>닫기</button>
      </form>
    );
  }
  return (
    <div className="bm-toolbar">
      <label className="bm-check"><input type="checkbox" checked={all} aria-label="전체 선택" onChange={(e) => onAll(e.target.checked)} /></label>
      <ManageDropdown label={changeLabel} groups={change} disabled={picked === 0} />
      <span className="bm-toolbar-right">
        {view && <ManageDropdown label="보기" groups={view} align="right" />}
        {extra}
        {search && <button type="button" className="bm-text-button" onClick={() => setOpen(true)}>검색 <Search size={icon.lg} aria-hidden /></button>}
      </span>
    </div>
  );
}
