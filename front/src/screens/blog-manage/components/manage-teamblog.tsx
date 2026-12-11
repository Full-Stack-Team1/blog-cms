// 팀블로그 (Tistory /manage/teamblog, measured 2026-11-20): note + [초대하기]; "활동 중인 멤버 n"; toolbar ☐ · 변경 ⌄ · 검색;
// one row per member: role (소유자 in accent), avatar, name, "작성글 n · 가입 2026. 10. 30.".
// Server (8-13, 2026-12-11): GET /api/blog/members, [초대하기] → 아이디 + 권한 → POST …/invite, [변경 ⌄]·row buttons →
// PATCH …/:userId { role } · DELETE …/:userId; "받은 초대" from GET /api/me/teams → 수락 POST …/:blogId/accept, 거절·나가기 DELETE.
// Members only show in the list: they do not write on the owner's blog (범위 밖). The vite dev mode has no server, so it keeps
// the owner row and says so.
import { useCallback, useEffect, useState } from "react";
import { USERS } from "@/dummy/blog";
import { TEAM } from "@/dummy/blog-manage";
import { usesLocalAuth } from "@/utils/local-auth";
import { answerTeam, inviteMember, loadMyTeams, loadTeam, removeMember, screenUser, setMemberRole, type MyTeam, type TeamMember, type TeamRole } from "@/utils/server-data";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";
import { ManageSelect } from "./manage-select";
import { ManageEmpty } from "./manage-empty";

const LOCAL = "vite 개발 모드에는 서버가 없어 팀원을 초대할 수 없어요 (button_action.md 8-13)";
const ROLE_LABEL: Record<TeamRole, string> = { owner: "소유자", manager: "관리자", editor: "편집자" };
const ROLE_OF: Record<string, "manager" | "editor"> = { 관리자: "manager", 편집자: "editor" };
const PICK_ROLES = ["편집자", "관리자"] as const;

function dotDay(iso: string | null) { if (!iso) return ""; const [y, m, d] = iso.slice(0, 10).split("-"); return `${y}. ${m}. ${d}.`; }

export function ManageTeamblog() {
  const { b } = useBlogCtx();
  const local = usesLocalAuth();
  const owner = useUser(TEAM[0].userId);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [mine, setMine] = useState<MyTeam[]>([]);
  const [loading, setLoading] = useState(!local);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [inviting, setInviting] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [role, setRole] = useState<(typeof PICK_ROLES)[number]>("편집자");

  const load = useCallback(() => {
    if (local) return;
    void Promise.all([loadTeam(), loadMyTeams()]).then(([t, m]) => {
      setLoading(false);
      if ("error" in t) b.say(t.error); else setTeam(t);
      if (!("error" in m)) setMine(m);
    });
  }, [local, b]);
  useEffect(load, [load]);

  /** Runs one server change; says the server's sentence on failure, otherwise `done` and reloads. */
  const run = (work: () => Promise<string | null>, done: string) => {
    if (local) { b.say(LOCAL); return; }
    void work().then((err) => { if (err) { b.say(err); return; } b.say(done); setPicked(new Set()); load(); });
  };
  const invite = () => {
    const id = loginId.trim();
    if (!id) { b.say("초대할 사람의 아이디를 적어 주세요."); return; }
    // The box stays open with the 아이디 when the server refuses it (없는 아이디·이미 초대), so it can be fixed.
    void inviteMember(id, ROLE_OF[role]).then((err) => {
      if (err) { b.say(err); return; }
      b.say(`${id}님을 ${role}로 초대했어요. 상대가 수락하면 활동 중인 멤버가 돼요.`);
      setLoginId(""); setInviting(false); load();
    });
  };
  const others = [...picked].filter((id) => team.some((m) => m.userId === id && m.role !== "owner"));
  const changeRole = (r: "manager" | "editor") => {
    if (others.length === 0) { b.say("권한을 바꿀 팀원을 골라 주세요."); return; }
    run(async () => { for (const id of others) { const err = await setMemberRole(id, r); if (err) return err; } return null; }, `${ROLE_LABEL[r]}로 바꿨어요.`);
  };
  const remove = (ids: string[]) => {
    if (ids.length === 0) { b.say("내보낼 팀원을 골라 주세요."); return; }
    if (!window.confirm(`${ids.length}명을 팀에서 내보낼까요? 초대 중이면 초대가 취소돼요.`)) return;
    run(async () => { for (const id of ids) { const err = await removeMember(id); if (err) return err; } return null; }, "팀에서 내보냈어요.");
  };

  const rows: TeamMember[] = local
    ? [{ userId: TEAM[0].userId, nickname: owner.name, loginId: null, role: "owner", status: "active", posts: TEAM[0].posts, invitedAt: null, joinedAt: TEAM[0].joined }]
    : team;
  const shown = q ? rows.filter((m) => `${m.nickname ?? ""} ${m.loginId ?? ""}`.includes(q)) : rows;
  const active = rows.filter((m) => m.status === "active").length;
  return (
    <section className="bm-page">
      <ManageHead title="팀블로그" />
      <div className="bm-box bm-box-note is-split">
        <p>블로거를 초대해 함께 팀블로그를 운영하거나 팀원 정보를 관리할 수 있습니다.<small>초대받은 사람이 수락하면 활동 중인 멤버가 됩니다.</small></p>
        <button type="button" className="bm-box-button" aria-expanded={inviting} onClick={() => (local ? b.say(LOCAL) : setInviting(!inviting))}>초대하기</button>
      </div>
      {inviting && (
        <form className="bm-add-form" onSubmit={(e) => { e.preventDefault(); invite(); }}>
          <input autoFocus value={loginId} placeholder="초대할 사람의 아이디" aria-label="초대할 사람의 아이디" maxLength={30} onChange={(e) => setLoginId(e.target.value)} />
          <ManageSelect label="권한" value={role} options={PICK_ROLES} onChange={setRole} />
          <span className="bm-add-buttons">
            <button type="button" className="bm-box-button" onClick={() => { setInviting(false); setLoginId(""); }}>취소</button>
            <button type="submit" className="bm-box-button" disabled={!loginId.trim()}>초대</button>
          </span>
        </form>
      )}
      <ManageHead title="활동 중인 멤버" count={active} />
      <div className="bm-box">
        <ManageToolbar all={shown.length > 0 && shown.every((m) => picked.has(m.userId))} picked={picked.size}
          onAll={(on) => setPicked(on ? new Set(shown.map((m) => m.userId)) : new Set())}
          change={[{ items: [
            { label: "관리자로 변경", onClick: () => changeRole("manager") },
            { label: "편집자로 변경", onClick: () => changeRole("editor") },
            { label: "내보내기", onClick: () => remove(others) },
          ] }]}
          search={{ place: "멤버", onSearch: (_f, text) => setQ(text.trim()) }} />
        {loading ? <ManageEmpty kind="search" text="불러오는 중이에요…" /> : shown.length === 0 ? <ManageEmpty kind="search" text="찾는 멤버가 없습니다." /> : (
          <ul className="bm-rows">
            {shown.map((m) => {
              const name = m.nickname ?? m.loginId ?? "알 수 없음";
              const isOwner = m.role === "owner";
              return (
                <li key={m.userId} className="bm-row">
                  <label className="bm-check"><input type="checkbox" checked={picked.has(m.userId)} aria-label={`${name} 선택`} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(m.userId); else n.delete(m.userId); return n; })} /></label>
                  <em className="bm-role">{ROLE_LABEL[m.role]}</em>
                  <img className="bm-avatar" src={(USERS[screenUser(m.userId)] ?? owner).avatar} alt="" loading="lazy" />
                  <b className="bm-row-title">{name}{m.loginId ? <small className="bm-muted"> {m.loginId}</small> : null}</b>
                  <span className="bm-row-meta is-right">
                    {m.status === "invited" ? <span>초대 중 · {dotDay(m.invitedAt)}</span> : <><span>작성글 {m.posts}</span><span>가입 {dotDay(m.joinedAt)}</span></>}
                  </span>
                  {!isOwner && (
                    <div className="bm-row-actions">
                      {m.status === "active" && (
                        <button type="button" className="bm-box-button" onClick={() => { const r = m.role === "manager" ? "editor" : "manager"; run(() => setMemberRole(m.userId, r), `${name}님을 ${ROLE_LABEL[r]}로 바꿨어요.`); }}>
                          {m.role === "manager" ? "편집자로" : "관리자로"}
                        </button>
                      )}
                      <button type="button" className="bm-box-button" onClick={() => remove([m.userId])}>{m.status === "invited" ? "초대 취소" : "내보내기"}</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <ManageHead title="받은 초대 · 참여 중인 팀" count={mine.length} />
      <div className="bm-box">
        {mine.length === 0 ? <ManageEmpty text={local ? LOCAL : "받은 초대가 없습니다."} /> : (
          <ul className="bm-rows">
            {mine.map((t) => {
              const blog = t.title ?? `${t.ownerNickname ?? "알 수 없음"}님의 블로그`;
              return (
                <li key={t.blogId} className="bm-row">
                  <em className="bm-role">{ROLE_LABEL[t.role]}</em>
                  <div className="bm-row-text">
                    <p className="bm-row-title">{blog}</p>
                    <p className="bm-row-meta"><span>{t.ownerNickname ?? "알 수 없음"}</span><span>{t.status === "invited" ? `초대 ${dotDay(t.invitedAt)}` : `가입 ${dotDay(t.joinedAt)}`}</span></p>
                  </div>
                  <span className="bm-button-row">
                    {t.status === "invited" ? (
                      <>
                        <button type="button" className="bm-box-button" onClick={() => run(() => answerTeam(t.blogId, true), `${blog} 팀에 들어갔어요.`)}>수락</button>
                        <button type="button" className="bm-box-button" onClick={() => run(() => answerTeam(t.blogId, false), "초대를 거절했어요.")}>거절</button>
                      </>
                    ) : (
                      <button type="button" className="bm-box-button" onClick={() => { if (window.confirm(`${blog} 팀에서 나갈까요?`)) run(() => answerTeam(t.blogId, false), "팀에서 나왔어요."); }}>나가기</button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
