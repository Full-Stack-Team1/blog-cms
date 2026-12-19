// The wooden display shelf (#592): one book per blog, front cover out, in the order the server sends. Not a ranking.
// A cover shows the blog's most popular post of the month. Pressing a book opens the notebook below; pressing it again closes it.
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { COLORS, coverPost } from "../monthly-view";

/** Books on one board. */
const PER_BOARD = 4;
const PER_BOARD_PHONE = 2;

function Book({ id, month, index, open, controls, onPress }: { id: string; month: string; index: number; open: boolean; controls: string; onPress: () => void }) {
  const u = useUser(id);
  const post = coverPost(id, month);
  return (
    <li>
      <button type="button" className={`bm-book is-c${index % COLORS}${post?.photo ? " has-photo" : ""}${open ? " is-open" : ""}`} aria-expanded={open} aria-controls={controls} onClick={onPress}>
        {post?.photo && <img src={post.photo} alt="" loading="lazy" />}
        <span className="bm-cover">
          <b>{post?.title ?? "이번 달에는 아직 글이 없어요"}</b>
          <small>{u.blogTitle}</small>
        </span>
      </button>
    </li>
  );
}

export function MonthlyShelf({ ids, month, openId, controls, onPress }: { ids: readonly string[]; month: string; openId: string | null; controls: string; onPress: (id: string) => void }) {
  const { phone } = useBlogCtx();
  const per = phone ? PER_BOARD_PHONE : PER_BOARD;
  // Empty places fill the last board up to its end.
  const empty = (per - (ids.length % per)) % per;
  return (
    <ul className="bm-case" aria-label="이달의 블로그 책장">
      {ids.map((id, i) => <Book key={id} id={id} month={month} index={i} open={id === openId} controls={controls} onPress={() => onPress(id)} />)}
      {Array.from({ length: empty }, (_, i) => <li key={`empty-${i}`} aria-hidden />)}
    </ul>
  );
}
