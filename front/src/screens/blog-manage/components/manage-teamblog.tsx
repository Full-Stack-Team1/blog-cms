// 팀블로그 (Tistory /manage/teamblog, measured 2026-11-20): note + [초대하기]; "활동 중인 멤버 n"; toolbar ☐ · 변경 ⌄ · 보기 ⌄ · 검색;
// one row per member: role (소유자 in accent), avatar, name, "작성글 n · 가입 2026. 10. 30."; page numbers.
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { TEAM } from "@/dummy/blog-manage";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageToolbar } from "./manage-toolbar";

const NOT_YET = "팀원 초대·권한 변경은 서버 연결 뒤에 돼요 (button_action.md 8-13)";

function dotDay(iso: string) { const [y, m, d] = iso.split("-"); return `${y}. ${m}. ${d}.`; }

export function ManageTeamblog() {
  const { b } = useBlogCtx();
  const owner = useUser(TEAM[0].userId);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  return (
    <section className="bm-page">
      <ManageHead title="팀블로그" />
      <div className="bm-box bm-box-note is-split">
        <p>블로거를 초대해 함께 팀블로그를 운영하거나 팀원 정보를 관리할 수 있습니다.</p>
        <button type="button" className="bm-box-button" onClick={() => b.say(NOT_YET)}>초대하기</button>
      </div>
      <ManageHead title="활동 중인 멤버" count={TEAM.length} />
      <div className="bm-box">
        <ManageToolbar all={picked.size === TEAM.length} picked={picked.size} onAll={(on) => setPicked(on ? new Set(TEAM.map((t) => t.userId)) : new Set())}
          change={[{ items: [{ label: "권한 변경", onClick: () => b.say(NOT_YET) }] }]}
          view={[{ items: [{ label: "전체", on: true, onClick: () => undefined }] }]}
          search={{ place: "멤버", onSearch: () => undefined }} />
        <ul className="bm-rows">
          {TEAM.map((t) => (
            <li key={t.userId} className="bm-row">
              <label className="bm-check"><input type="checkbox" checked={picked.has(t.userId)} aria-label={`${owner.name} 선택`} onChange={(e) => setPicked(e.target.checked ? new Set([t.userId]) : new Set())} /></label>
              <em className="bm-role">{t.role}</em>
              <img className="bm-avatar" src={owner.avatar} alt="" loading="lazy" />
              <b className="bm-row-title">{owner.name}</b>
              <span className="bm-row-meta is-right"><span>작성글 {t.posts}</span><span>가입 {dotDay(t.joined)}</span></span>
            </li>
          ))}
        </ul>
      </div>
      <nav className="bm-pages" aria-label="페이지">
        <button type="button" aria-label="이전 페이지" disabled><ChevronLeft size={icon.md} aria-hidden /></button>
        <span aria-current="page">1</span>
        <button type="button" aria-label="다음 페이지" disabled><ChevronRight size={icon.md} aria-hidden /></button>
      </nav>
    </section>
  );
}
