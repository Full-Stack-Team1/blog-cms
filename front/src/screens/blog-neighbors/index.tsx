// 이웃목록 (photo mine 8·9): ←, title, [새그룹], tabs "내가 추가한 / 나를 추가한", search (내가 추가한 only), n people · sort ⌄,
// and per row: avatar, name, blog name, [서로이웃|이웃], ⋮.
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronDown, EllipsisVertical, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { MY_NEIGHBORS, NEIGHBORS_OF_ME, USERS, type Neighbor } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";
import { Segmented } from "@/ui/components/segmented";

const SORTS = { added: "이웃추가순", name: "이름순" } as const;

export function NeighborsPage({ initialTab = "mine" }: { initialTab?: "mine" | "me" }) {
  const { b } = useBlogCtx();
  const [tab, setTab] = useState<"mine" | "me">(initialTab);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("added");
  const base: Neighbor[] = tab === "mine" ? MY_NEIGHBORS : NEIGHBORS_OF_ME;
  const list = base
    .filter((n) => !q || [USERS[n.userId].name, USERS[n.userId].blogTitle].some((s) => s.includes(q)))
    .sort((a, c) => (sort === "added" ? a.addedAt.localeCompare(c.addedAt) : USERS[a.userId].name.localeCompare(USERS[c.userId].name, "ko")));
  return (
    <div className="bl-subpage">
      <PageHead title="이웃목록" right={<button type="button" className="bl-outline is-small" onClick={() => b.say("이웃 그룹은 아직 연결되지 않았어요 (button_action.md 8-7)")}>새그룹</button>} />
      <Segmented tabs className="bl-tabs-line" value={tab} onChange={setTab} options={[["mine", "내가 추가한"], ["me", "나를 추가한"]]} />
      {tab === "mine" && (
        <label className="bl-search">
          <Search size={icon.lg} aria-hidden />
          <input value={q} placeholder="블로그명, 별명을 검색해보세요." aria-label="이웃 검색" onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      <div className="bl-list-head">
        <span>{list.length}명</span>
        {tab === "mine" && (
          <button type="button" onClick={() => setSort(sort === "added" ? "name" : "added")}>{SORTS[sort]} <ChevronDown size={icon.md} aria-hidden /></button>
        )}
      </div>
      <ul className="bl-people">
        {list.map((n) => {
          const u = USERS[n.userId];
          return (
            <li key={n.userId}>
              <Link to={blogHref.blog(n.userId)}>
                <img className="bl-avatar is-row" src={u.avatar} alt="" />
                <span><b>{u.name}</b><small>{u.blogTitle}</small></span>
              </Link>
              <span className="bl-badge">{n.mutual ? "서로이웃" : "이웃"}</span>
              <button type="button" className="bl-icon-button" aria-label={`${u.name} 메뉴`} onClick={() => b.say("이웃 끊기·그룹 이동은 아직 연결되지 않았어요 (button_action.md 8-7)")}><EllipsisVertical size={icon.lg} aria-hidden /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
