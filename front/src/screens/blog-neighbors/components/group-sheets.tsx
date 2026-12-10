// 이웃 그룹 창 두 개 (button_action.md 8-7): [새그룹] → 그룹 관리(만들기·이름 바꾸기·지우기),
// 줄의 ⋮ → 그 이웃의 그룹 이동과 이웃 끊기.
import { useEffect, useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { icon } from "@/ui/theme";
import { MY_NEIGHBORS, NEIGHBOR_GROUPS, USERS } from "@/dummy/blog";
import { useBlogCtx } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { setNeighbor, touch } from "@/utils/server-data";
import { GROUP_NAME_MAX, addGroup, removeGroup, renameGroup, setGroup } from "@/utils/neighbor-groups";

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const titleId = useId();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="bl-dim" onClick={onClose}>
      <section className="bl-sheet bl-groups" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="bl-sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="bl-icon-button" aria-label="닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

/** [새그룹]: make a group, and rename or delete the ones I have. */
export function GroupsSheet({ onClose }: { onClose: () => void }) {
  const { b } = useBlogCtx();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (work: Promise<string | null>, done: string, after?: () => void) => {
    setBusy(true);
    void work.then((err) => {
      setBusy(false);
      b.say(err ?? done);
      if (!err) after?.();
    });
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    run(addGroup(name), "그룹을 만들었어요.", () => setName(""));
  };
  const rename = (e: FormEvent) => {
    e.preventDefault();
    if (editing) run(renameGroup(editing.id, editing.name), "그룹 이름을 바꿨어요.", () => setEditing(null));
  };
  return (
    <Sheet title="이웃 그룹" onClose={onClose}>
      <form className="bl-groups-new" onSubmit={create}>
        <input value={name} maxLength={GROUP_NAME_MAX} placeholder="새 그룹 이름" aria-label="새 그룹 이름" onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="bl-outline is-small" disabled={busy || !name.trim()}>만들기</button>
      </form>
      {NEIGHBOR_GROUPS.length === 0 ? (
        <p className="bl-groups-empty">아직 그룹이 없어요. 이름을 넣고 [만들기]를 눌러 보세요.</p>
      ) : (
        <ul className="bl-groups-list">
          {NEIGHBOR_GROUPS.map((g) => (
            <li key={g.id}>
              {editing?.id === g.id ? (
                <form className="bl-groups-edit" onSubmit={rename}>
                  <input value={editing.name} maxLength={GROUP_NAME_MAX} aria-label={`${g.name} 새 이름`} autoFocus onChange={(e) => setEditing({ id: g.id, name: e.target.value })} />
                  <button type="submit" className="bl-outline is-small" disabled={busy || !editing.name.trim()}>저장</button>
                  <button type="button" className="bl-text-button" onClick={() => setEditing(null)}>취소</button>
                </form>
              ) : (
                <>
                  <span><b>{g.name}</b> <small>{g.count}명</small></span>
                  <button type="button" className="bl-text-button" disabled={busy} onClick={() => setEditing({ id: g.id, name: g.name })}>이름변경</button>
                  <button type="button" className="bl-text-button is-danger" disabled={busy}
                    onClick={() => { if (window.confirm(`"${g.name}" 그룹을 지울까요? 그룹의 이웃은 그대로 남아요.`)) run(removeGroup(g.id), "그룹을 지웠어요."); }}>삭제</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** ⋮ on a neighbor I added: move it to a group (or 그룹 없음), or stop being neighbors. */
export function NeighborMenuSheet({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { b } = useBlogCtx();
  const [busy, setBusy] = useState(false);
  const current = MY_NEIGHBORS.find((n) => n.userId === userId)?.groupId ?? null;
  const name = USERS[userId]?.name ?? "이웃";
  const move = (groupId: string | null) => {
    if (groupId === current) return;
    setBusy(true);
    void setGroup(userId, groupId).then((err) => {
      setBusy(false);
      b.say(err ?? "그룹을 옮겼어요.");
      if (!err) onClose();
    });
  };
  const unfollow = () => {
    if (!window.confirm(`${name}님과 이웃을 끊을까요?`)) return;
    if (usesLocalAuth()) {
      const at = MY_NEIGHBORS.findIndex((n) => n.userId === userId);
      if (at >= 0) MY_NEIGHBORS.splice(at, 1);
      touch();
      b.say("이웃을 끊었어요.");
      onClose();
      return;
    }
    setBusy(true);
    void setNeighbor(userId, false).then((err) => {
      setBusy(false);
      b.say(err ?? "이웃을 끊었어요.");
      if (!err) onClose();
    });
  };
  return (
    <Sheet title={name} onClose={onClose}>
      <fieldset className="bl-report-reasons" disabled={busy}>
        <legend>그룹 이동</legend>
        {[{ id: null as string | null, name: "그룹 없음" }, ...NEIGHBOR_GROUPS].map((g) => (
          <label key={g.id ?? "none"}>
            <input type="radio" name="group" checked={current === g.id} onChange={() => move(g.id)} />
            <span>{g.name}</span>
          </label>
        ))}
      </fieldset>
      {NEIGHBOR_GROUPS.length === 0 && <p className="bl-groups-empty">그룹은 위의 [새그룹]에서 만들 수 있어요.</p>}
      <button type="button" className="bl-groups-unfollow" disabled={busy} onClick={unfollow}>이웃 끊기</button>
    </Sheet>
  );
}
