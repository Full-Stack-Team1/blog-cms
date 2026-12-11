// 이웃목록 (photo mine 8·9): ←, title, [새그룹], tabs "내가 추가한 / 나를 추가한", search (내가 추가한 only), n people · sort ⌄,
// and per row: avatar, name, blog name, [서로이웃|이웃], ⋮. 내가 추가한 also has group chips (전체 · each group).
// [새그룹] opens 이웃 그룹 (make · rename · delete); ⋮ opens 그룹 이동 · 이웃 끊기 (button_action.md 8-7).
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronDown, EllipsisVertical, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { MY_NEIGHBORS, NEIGHBOR_GROUPS, NEIGHBORS_OF_ME, USERS, type Neighbor } from "@/dummy/blog";
import { useServerData } from "@/utils/server-data";
import { GroupsSheet, NeighborMenuSheet } from "./components/group-sheets";
import { blogHref } from "@/utils/blog-routes";
import { PageHead } from "@/components/blog/page-head";
import { Segmented } from "@/ui/components/segmented";

const SORTS = { added: "이웃추가순", name: "이름순" } as const;

export function NeighborsPage({ initialTab = "mine" }: { initialTab?: "mine" | "me" }) {
  useServerData();
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [tab, setTab] = useState<"mine" | "me">(initialTab);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("added");
  const base: Neighbor[] = tab === "mine" ? MY_NEIGHBORS : NEIGHBORS_OF_ME;
  const list = base
    .filter((n) => tab !== "mine" || !group || n.groupId === group)
    .filter((n) => !q || [USERS[n.userId].name, USERS[n.userId].blogTitle].some((s) => s.includes(q)))
    .sort((a, c) => (sort === "added" ? a.addedAt.localeCompare(c.addedAt) : USERS[a.userId].name.localeCompare(USERS[c.userId].name, "ko")));
  return (
    <div className="bl-subpage">
      <PageHead title="이웃목록" right={<button type="button" className="bl-outline is-small" onClick={() => setGroupsOpen(true)}>새그룹</button>} />
      <Segmented tabs className="bl-tabs-line" value={tab} onChange={setTab} options={[["mine", "내가 추가한"], ["me", "나를 추가한"]]} />
      {tab === "mine" && (
        <label className="bl-search">
          <Search size={icon.lg} aria-hidden />
          <input value={q} placeholder="블로그명, 별명을 검색해보세요." aria-label="이웃 검색" onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {tab === "mine" && NEIGHBOR_GROUPS.length > 0 && (
        <div className="bl-group-chips" role="group" aria-label="이웃 그룹">
          {[{ id: null as string | null, name: "전체" }, ...NEIGHBOR_GROUPS].map((g) => (
            <button key={g.id ?? "all"} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</button>
          ))}
        </div>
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
                <img className="bl-avatar is-row" src={u.avatar} alt="" loading="lazy" />
                <span><b>{u.name}</b><small>{u.blogTitle}</small></span>
              </Link>
              <span className="bl-badge">{n.mutual ? "서로이웃" : "이웃"}</span>
              {tab === "mine" && <button type="button" className="bl-icon-button" aria-label={`${u.name} 메뉴`} onClick={() => setMenuFor(n.userId)}><EllipsisVertical size={icon.lg} aria-hidden /></button>}
            </li>
          );
        })}
      </ul>
      {groupsOpen && <GroupsSheet onClose={() => setGroupsOpen(false)} />}
      {menuFor && <NeighborMenuSheet userId={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}
