// Rows of a blog's categories with post counts and an N mark (a post under a day old): the phone's 카테고리 창 and the list
// under "전체글 ⌄". The owner's 카테고리 설정 (#400): names up to nameLength characters, counts only when showCount.
import { Link } from "react-router-dom";
import { CATEGORIES, ME } from "@/dummy/blog";
import { blogPosts, shownCategories } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useCategoryDisplay } from "@/hooks/use-category-display";

const DAY_MS = 24 * 60 * 60 * 1000;

/** current: the category shown now, null for 전체글, undefined when neither (a tag's posts). */
export function CategoryRows({ owner, current, onPick }: { owner: string; current: string | null | undefined; onPick: () => void }) {
  const all = blogPosts(owner, ME);
  const { shortName, showCount } = useCategoryDisplay(owner);
  const isNew = (cat: string) => all.some((p) => p.category === cat && Date.now() - new Date(p.at).getTime() < DAY_MS);
  return (
    <ul className="bl-categories">
      <li className="is-all">
        <Link to={blogHref.blog(owner)} aria-current={current === null ? "page" : undefined} onClick={onPick}><span>전체글</span>{showCount && <span>{all.length}</span>}</Link>
      </li>
      {shownCategories(CATEGORIES[owner] ?? [], all).map((cat) => (
        <li key={cat}>
          <Link to={blogHref.blog(owner, cat)} aria-current={current === cat ? "page" : undefined} onClick={onPick}>
            <span title={cat}>{shortName(cat)}{isNew(cat) && <i className="bl-new" aria-label="새 글">N</i>}</span>
            {showCount && <span>{all.filter((p) => p.category === cat).length}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
