// The 3 view buttons right of 게시판 (photo mine 1): grid (photos only), list (small photo + title), card (photo + title + 3 lines).
import { LayoutGrid, LayoutList, Rows2 } from "lucide-react";
import { icon } from "@/ui/theme";
import type { ListView } from "@/hooks/use-blog";
import { useBlogCtx } from "@/contexts/blog-context";

const VIEWS: { value: ListView; label: string; Icon: typeof LayoutGrid }[] = [
  { value: "grid", label: "그리드형", Icon: LayoutGrid },
  { value: "list", label: "목록형", Icon: LayoutList },
  { value: "card", label: "카드형", Icon: Rows2 },
];

export function ViewSwitch() {
  const { b } = useBlogCtx();
  return (
    <div className="bl-view-switch" role="radiogroup" aria-label="보기 방식">
      {VIEWS.map(({ value, label, Icon }) => (
        <button key={value} type="button" role="radio" aria-checked={b.view === value} aria-label={label} className={b.view === value ? "is-on" : undefined} onClick={() => b.setView(value)}>
          <Icon size={icon.xl} aria-hidden />
        </button>
      ))}
    </div>
  );
}
