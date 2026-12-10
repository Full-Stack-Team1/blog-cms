// 방명록 관리 · 방명록 휴지통 (button_action.md 8-13): the same toolbar and rows as 댓글 관리 (manage-comments.tsx), on the server.
// GET /api/manage/guestbook?trash=1&q=, [변경 ⌄] 휴지통으로 이동 · 복구 · 영구 삭제 → POST …/trash · …/restore, DELETE (ids picked).
// The vite dev mode has no server, so it keeps the dummy list (empty) on screen only.
import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { USERS } from "@/dummy/blog";
import { GUESTBOOK } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { dashDateTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { changeManageGuestbook, loadManageGuestbook, type GuestbookEntry } from "@/utils/server-data";
import { useBlogCtx } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageEmpty } from "./manage-empty";

type Action = "trash" | "restore" | "delete";
const DONE: Record<Action, string> = { trash: "휴지통으로 옮겼어요.", restore: "복구했어요.", delete: "영구 삭제했어요." };

export function ManageGuestbook({ trash }: { trash: boolean }) {
  const { b } = useBlogCtx();
  const local = usesLocalAuth();
  const [rows, setRows] = useState<GuestbookEntry[]>(() => (local && !trash ? GUESTBOOK.map((g) => ({ ...g, canDelete: true })) : []));
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(!local);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");

  const load = useCallback((cursor: string | null) => {
    if (local) return;
    if (!cursor) setLoading(true);
    void loadManageGuestbook(trash, q, cursor).then((page) => {
      setLoading(false);
      if ("error" in page) { b.say(page.error); return; }
      setRows((rs) => (cursor ? [...rs, ...page.items.filter((e) => !rs.some((r) => r.id === e.id))] : page.items));
      setNext(page.nextCursor);
    });
  }, [local, trash, q, b]);
  useEffect(() => { setPicked(new Set()); load(null); }, [load]);

  const run = (action: Action, ids: string[]) => {
    if (ids.length === 0) { b.say("방명록을 골라 주세요."); return; }
    if (action === "delete" && !window.confirm(`${ids.length}개를 영구 삭제할까요? 되돌릴 수 없어요.`)) return;
    if (local) { setRows((rs) => rs.filter((r) => !ids.includes(r.id))); setPicked(new Set()); return; }
    void changeManageGuestbook(action, ids).then((r) => {
      if (typeof r === "string") { b.say(r); return; }
      b.say(DONE[action]); setPicked(new Set()); load(null);
    });
  };
  const shown = local && q ? rows.filter((r) => r.text.includes(q)) : rows;
  const other = trash ? blogHref.manage("guestbook") : blogHref.manage("guestbook/trash");
  return (
    <section className="bm-page">
      <ManageHead title={trash ? "방명록 휴지통" : "방명록 관리"} count={shown.length} />
      <div className="bm-box">
        <ManageToolbar
          all={shown.length > 0 && shown.every((r) => picked.has(r.id))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((r) => r.id)) : new Set())}
          change={[{ items: trash ? [{ label: "복구", onClick: () => run("restore", [...picked]) }, { label: "영구 삭제", onClick: () => run("delete", [...picked]) }] : [{ label: "휴지통으로 이동", onClick: () => run("trash", [...picked]) }] }]}
          extra={<Link className="bm-text-button" to={other}>{trash ? "방명록 관리" : "방명록 휴지통"} <ChevronRight size={icon.sm} aria-hidden /></Link>}
          search={{ place: "방명록 관리", onSearch: (_f, text) => setQ(text) }}
        />
        {loading ? <ManageEmpty kind="search" text="불러오는 중이에요…" /> : shown.length === 0 ? <ManageEmpty kind="search" text={q ? "찾는 방명록이 없습니다." : trash ? "휴지통에 방명록이 없습니다." : "아직 등록된 방명록이 없습니다."} /> : (
          <ul className="bm-rows">
            {shown.map((r) => {
              const name = USERS[r.userId]?.name ?? r.userId;
              return (
                <li key={r.id} className="bm-row">
                  <label className="bm-check"><input type="checkbox" checked={picked.has(r.id)} aria-label={`${name}의 방명록 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /></label>
                  <div className="bm-row-text">
                    <p className="bm-row-title">{r.text}</p>
                    <p className="bm-row-meta"><Link to={blogHref.blog(r.userId)}>{name}</Link><span>{dashDateTime(r.at)}</span></p>
                  </div>
                  <div className="bm-row-actions">
                    <button type="button" className="bm-box-button" onClick={() => run(trash ? "restore" : "trash", [r.id])}>{trash ? "복구" : "삭제"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {next && <button type="button" className="bm-box-button bm-more" onClick={() => load(next)}>더 보기</button>}
      </div>
    </section>
  );
}
