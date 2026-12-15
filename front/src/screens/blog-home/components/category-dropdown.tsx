// "전체글 ⌄" above a blog's posts: the categories open as a list right under the button (팀장 2026-12-15), without the tags.
// Pressing outside, Esc, the button again or a category closes it.
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { icon } from "@/ui/theme";
import { CategoryRows } from "@/components/blog/category-rows";

export function CategoryDropdown({ owner, heading, current }: { owner: string; heading: string | null; current: string | null | undefined }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="bl-board-pick" ref={box}>
      <button ref={button} type="button" className="bl-board-name" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {heading ?? "전체글"} <ChevronDown size={icon.lg} aria-hidden />
      </button>
      {open && <nav className="bl-board-list" aria-label="카테고리 목록"><CategoryRows owner={owner} current={current} onPick={() => setOpen(false)} /></nav>}
    </div>
  );
}
