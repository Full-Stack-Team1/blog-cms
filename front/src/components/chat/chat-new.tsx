// 새 대화: pick who to write to (docs/dm-chat-design.md R4). A search box (nickname or id), then the people I talked with
// lately and my neighbors. Picking someone opens our one room (D1; server: POST /api/dm/rooms, users: GET /api/dm/users?q=).
import { useEffect, useState } from "react";
import { ChevronLeft, Search, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, MY_NEIGHBORS, USERS, type BlogUser } from "@/dummy/blog";
import { useChatCtx } from "@/contexts/chat-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { isServerId } from "@/utils/server-data";
import { searchDmUsers } from "@/hooks/use-server-chat";

/** At most this many people per group. */
const LIMIT = 20;

export function ChatNew({ onClose }: { onClose?: () => void }) {
  const chat = useChatCtx();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const recent = chat.summaries.map((r) => USERS[r.userId]).filter(Boolean).slice(0, LIMIT);
  const local = usesLocalAuth();
  // On the server the search asks GET /api/dm/users; the neighbor list is still stand-in data, so it shows only locally.
  const [hits, setHits] = useState<string[]>([]);
  useEffect(() => {
    if (local || !query) { setHits([]); return; }
    let live = true;
    const t = setTimeout(() => { void searchDmUsers(query).then((ids) => { if (live) setHits(ids); }); }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [local, query]);
  const neighbors = local ? MY_NEIGHBORS.map((n) => USERS[n.userId]).filter((u) => u && !recent.includes(u)).slice(0, LIMIT) : [];
  const found = !local ? hits.map((id) => USERS[id]).filter(Boolean) : query
    ? Object.values(USERS).filter((u) => u.id !== ME && (u.name.toLowerCase().includes(query) || u.id.toLowerCase().startsWith(query))).slice(0, LIMIT)
    : [];
  const row = (u: BlogUser) => (
    <li key={u.id}>
      <button type="button" onClick={() => chat.openRoomWith(u.id)}>
        <img className="bl-avatar is-row" src={u.avatar} alt="" loading="lazy" />
        <span><b>{u.name}</b>{!isServerId(u.id) && <small>@{u.id}</small>}</span>
      </button>
    </li>
  );
  return (
    <section className="bl-chat-new" aria-label="새 메시지">
      <header className="bl-chat-head">
        <button type="button" className="bl-icon-button" aria-label="대화 목록으로" onClick={chat.showList}><ChevronLeft size={icon.xl} aria-hidden /></button>
        <h2>새 메시지</h2>
        {onClose && <button type="button" className="bl-icon-button" aria-label="대화 상자 닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>}
      </header>
      <label className="bl-search">
        <Search size={icon.lg} aria-hidden />
        <input type="search" value={q} placeholder="닉네임이나 아이디 검색" aria-label="받는 사람 검색" onChange={(e) => setQ(e.target.value)} autoFocus />
      </label>
      <div className="bl-chat-people">
        {query ? (
          found.length ? <ul>{found.map(row)}</ul> : <p className="bl-empty">찾는 사람이 없어요.</p>
        ) : (
          <>
            {recent.length > 0 && <><h3>최근 대화</h3><ul>{recent.map(row)}</ul></>}
            {neighbors.length > 0 && <><h3>이웃</h3><ul>{neighbors.map(row)}</ul></>}
          </>
        )}
      </div>
    </section>
  );
}
