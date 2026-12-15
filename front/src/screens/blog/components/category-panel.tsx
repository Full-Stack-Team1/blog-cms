// Categories on a phone (photo mine 3·7), opened by ☰: X, "카테고리", ⚙, the category rows, then the blog's tags (server).
// "전체글 ⌄" above the posts opens the same rows right under itself instead (blog-home category-dropdown.tsx).
import { Link } from "react-router-dom";
import { useEffect } from "react";
import { Settings, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { blogPosts } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { CategoryRows } from "@/components/blog/category-rows";
import { TagList, useBlogTags } from "@/components/blog/tag-list";

export function CategoryPanel({ owner, current }: { owner: string; current: string | null }) {
  const { b } = useBlogCtx();
  const close = () => b.setSheet(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") b.setSheet(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b]);
  const tags = useBlogTags(owner, blogPosts(owner, ME).length);
  return (
    <div className="bl-dim is-panel" onClick={close}>
      <section className="bl-panel" role="dialog" aria-modal="true" aria-label="카테고리" onClick={(e) => e.stopPropagation()}>
        <header className="bl-panel-head">
          <button type="button" className="bl-icon-button" aria-label="닫기" onClick={close}><X size={icon.xl} aria-hidden /></button>
          <h2>카테고리</h2>
          {owner === ME && <Link className="bl-icon-button" to={blogHref.edit} aria-label="카테고리 설정" onClick={close}><Settings size={icon.xl} aria-hidden /></Link>}
        </header>
        <CategoryRows owner={owner} current={current} onPick={close} />
        {tags.length > 0 && (
          <>
            <h3 className="bl-panel-sub">태그</h3>
            <TagList owner={owner} tags={tags} current={null} className="bl-panel-tags" onPick={close} />
          </>
        )}
      </section>
    </div>
  );
}
