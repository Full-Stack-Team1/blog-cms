// The library shelf under the notebook (#589): one book per blog, in the order the server sends. Not a ranking, so no numbers.
// Pressing a book pulls it out and opens that blog in the notebook above.
import { useUser } from "@/contexts/blog-context";
import { COLORS, recentPhotos, shortName } from "../monthly-view";

/** Book heights in percent of the shelf. Only for looks: they say nothing about the blog. */
const HEIGHTS = [86, 74, 92, 80, 88, 70, 94, 78];

function Book({ id, index, open, onOpen }: { id: string; index: number; open: boolean; onOpen: () => void }) {
  const u = useUser(id);
  const cover = recentPhotos(id)[0];
  return (
    <li className={`bm-book is-c${index % COLORS}${open ? " is-open" : ""}`} style={{ height: `${open ? 100 : HEIGHTS[index % HEIGHTS.length]}%` }}>
      <button type="button" aria-pressed={open} aria-label={`${u.blogTitle} 펼치기`} onClick={onOpen}>
        <b>{open ? u.blogTitle : shortName(u.blogTitle)}</b>
        {open && cover && <img src={cover.src} alt="" loading="lazy" />}
      </button>
    </li>
  );
}

export function MonthlyShelf({ ids, openId, onOpen }: { ids: readonly string[]; openId: string; onOpen: (id: string) => void }) {
  return (
    <section className="bm-library">
      <h2>책장에서 고르기</h2>
      <ul className="bm-shelf">
        {ids.map((id, i) => <Book key={id} id={id} index={i} open={id === openId} onOpen={() => onOpen(id)} />)}
      </ul>
    </section>
  );
}
