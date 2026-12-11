// Categories (photo mine 3·7): X, "카테고리", ⚙, all posts n, posts per category, and an N mark if a post is under a day old.
// On someone else's blog only public posts count. Both ☰ and "게시판 ⌄" open this panel. The blog's tags (server) follow below.
// The owner's 카테고리 설정 (GET /api/blogs/:id categoryDisplay, #400): names up to nameLength characters, counts only when showCount.
import { Link } from "react-router-dom";
import { useEffect } from "react";
import { Settings, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, ME } from "@/dummy/blog";
import { CATEGORY_SETTING } from "@/dummy/blog-manage";
import { blogPosts } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { TagList, useBlogTags } from "@/components/blog/tag-list";

const DAY_MS = 24 * 60 * 60 * 1000;

export function CategoryPanel({ owner, current }: { owner: string; current: string | null }) {
  const { b } = useBlogCtx();
  const close = () => b.setSheet(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") b.setSheet(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b]);
  const all = blogPosts(owner, ME);
  const { nameLength, showCount } = useUser(owner).categoryDisplay ?? CATEGORY_SETTING;
  const shortName = (name: string) => Array.from(name).slice(0, nameLength).join("");
  const tags = useBlogTags(owner, all.length);
  const isNew = (cat: string) => all.some((p) => p.category === cat && Date.now() - new Date(p.at).getTime() < DAY_MS);
  return (
    <div className="bl-dim is-panel" onClick={close}>
      <section className="bl-panel" role="dialog" aria-modal="true" aria-label="카테고리" onClick={(e) => e.stopPropagation()}>
        <header className="bl-panel-head">
          <button type="button" className="bl-icon-button" aria-label="닫기" onClick={close}><X size={icon.xl} aria-hidden /></button>
          <h2>카테고리</h2>
          {owner === ME && <Link className="bl-icon-button" to={blogHref.edit} aria-label="카테고리 설정" onClick={close}><Settings size={icon.xl} aria-hidden /></Link>}
        </header>
        <ul className="bl-categories">
          <li className="is-all">
            <Link to={blogHref.blog(owner)} aria-current={!current ? "page" : undefined} onClick={close}><span>전체글</span>{showCount && <span>{all.length}</span>}</Link>
          </li>
          {(CATEGORIES[owner] ?? []).map((cat) => (
            <li key={cat}>
              <Link to={blogHref.blog(owner, cat)} aria-current={current === cat ? "page" : undefined} onClick={close}>
                <span title={cat}>{shortName(cat)}{isNew(cat) && <i className="bl-new" aria-label="새 글">N</i>}</span>
                {showCount && <span>{all.filter((p) => p.category === cat).length}</span>}
              </Link>
            </li>
          ))}
        </ul>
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
