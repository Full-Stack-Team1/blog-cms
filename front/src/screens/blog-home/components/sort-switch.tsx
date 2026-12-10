// 정렬 ⌄ left of the view buttons (과제 명세 (1)-필수1, button_action.md 8-5): 최신순 (default) or 오래된순, by publish time.
import type { BlogPostSort } from "@/utils/server-data";

const SORTS: { value: BlogPostSort; label: string }[] = [
  { value: "latest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
];

export function SortSwitch({ sort, onChange }: { sort: BlogPostSort; onChange: (sort: BlogPostSort) => void }) {
  return (
    <select className="bl-board-sort" aria-label="정렬" value={sort} onChange={(e) => onChange(e.target.value as BlogPostSort)}>
      {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
