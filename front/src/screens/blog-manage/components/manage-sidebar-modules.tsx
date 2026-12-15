// 사이드바 (Tistory /manage/design/sidebar, measured 2026-11-20): note; left 기본 모듈 (with + to add) and 사용자 모듈,
// right 사이드바1 (modules in order, — to take out); rows can be dragged; [↻ 초기화] [미리보기 ↗] [변경사항 저장];
// then 사이드바 설정 (counts and lengths of recent posts/comments/notices, archive months, link length, tags and their order).
import { useState } from "react";
import { GripVertical, Minus, Plus, RotateCcw } from "lucide-react";
import { icon } from "@/ui/theme";
import { SIDEBAR_FREE, SIDEBAR_ON, SIDEBAR_SETTING } from "@/dummy/blog-manage";
import { useBlogCtx } from "@/contexts/blog-context";
import { putSettingsThen, saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

const TAG_ORDER = ["임의순", "이름순", "인기순"] as const;
/** Every module the screen offers; the ones not on 사이드바1 are 기본 모듈. */
const ALL_MODULES = [...SIDEBAR_ON, ...SIDEBAR_FREE];

export function ManageSidebarModules() {
  const [free, setFree] = useState(SIDEBAR_FREE);
  const [on, setOn] = useState(SIDEBAR_ON);
  const [drag, setDrag] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [s, setS] = useState({ ...SIDEBAR_SETTING });
  const [sDirty, setSDirty] = useState(false);
  const { b } = useBlogCtx();
  useBlogSettings((saved) => {
    setOn(saved.sidebarModules);
    setFree(ALL_MODULES.filter((m) => !saved.sidebarModules.includes(m)));
    setS({ ...saved.sidebar });
  });
  const saveModules = () => putSettingsThen({ path: "/api/blog/sidebar", body: { modules: on } }, () => setDirty(false), b.say);
  const saveSetting = () => saveSettingsThen({ sidebar: s }, () => setSDirty(false), b.say);
  const move = (m: string, to: "on" | "free") => {
    setFree((f) => (to === "free" ? [...f, m] : f.filter((x) => x !== m)));
    setOn((o) => (to === "on" ? [...o, m] : o.filter((x) => x !== m)));
    setDirty(true);
  };
  // 끌어 놓기 (유저 시나리오 C15 문제 2): 사이드바1 안에서는 순서 바꾸기, 기본 모듈을 사이드바1에 놓으면 그 자리에 넣기,
  // 사이드바1 모듈을 기본 모듈 쪽에 놓으면 빼기. 전에는 기본 모듈을 끌어 넣어도 상태에 안 들어가 저장되지 않았다.
  const drop = (target: string | null) => {
    if (!drag || drag === target) { setDrag(null); return; }
    const fromFree = !on.includes(drag);
    if (fromFree) setFree((f) => f.filter((x) => x !== drag));
    setOn((o) => {
      const n = o.filter((x) => x !== drag);
      const at = target === null ? n.length : n.indexOf(target);
      n.splice(at < 0 ? n.length : at, 0, drag);
      return n;
    });
    setDrag(null); setDirty(true);
  };
  const dropToFree = () => {
    if (drag && on.includes(drag)) move(drag, "free");
    setDrag(null);
  };
  const num = (k: keyof typeof s, label: string) => (
    <input className="bm-num" type="number" value={s[k] as number} aria-label={label} onChange={(e) => { setS((x) => ({ ...x, [k]: Number(e.target.value) })); setSDirty(true); }} />
  );
  return (
    <section className="bm-page">
      <ManageHead title="사이드바" />
      <div className="bm-box">
        <p className="bm-box-note">블로그에 표시될 사이드바 순서를 조정하고 관련 설정을 할 수 있습니다.<small>드래그 앤 드롭으로 사이드바 모듈을 추가하거나 뺄 수 있습니다.</small></p>
        <div className="bm-modules">
          <div className="bm-module-col">
            <p className="bm-module-head">기본 모듈</p>
            <ul aria-label="기본 모듈" onDragOver={(e) => e.preventDefault()} onDrop={dropToFree}>{free.map((m) => <li key={m} draggable onDragStart={() => setDrag(m)} onDragEnd={() => setDrag(null)} className={drag === m ? "is-dragging" : undefined}><GripVertical size={icon.md} aria-hidden /><span>{m}</span><button type="button" aria-label={`${m} 추가`} onClick={() => move(m, "on")}><Plus size={icon.md} aria-hidden /></button></li>)}</ul>
            <p className="bm-module-head">사용자 모듈</p>
          </div>
          <div className="bm-module-col is-on">
            <p className="bm-module-head">사이드바1</p>
            <ul aria-label="사이드바1" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.target === e.currentTarget) drop(null); }}>
              {on.map((m) => (
                <li key={m} draggable onDragStart={() => setDrag(m)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(m); }} onDragEnd={() => setDrag(null)} className={drag === m ? "is-dragging" : undefined}>
                  <GripVertical size={icon.md} aria-hidden /><span>{m}</span>
                  <button type="button" aria-label={`${m} 삭제`} onClick={() => move(m, "free")}><Minus size={icon.md} aria-hidden /></button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <ManageSave dirty={dirty} preview onSave={saveModules} left={<button type="button" className="bm-text-button" onClick={() => { setFree(SIDEBAR_FREE); setOn(SIDEBAR_ON); setDirty(true); }}><RotateCcw size={icon.sm} aria-hidden /> 초기화</button>} />
      </div>

      <ManageHead title="사이드바 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">최근 글은 {num("posts", "최근 글 개수")} 개 표시되며 {num("postLength", "최근 글 글자 수")} 글자까지 표시됩니다.</div>
          <div className="bm-sentence">최근 댓글은 {num("comments", "최근 댓글 개수")} 개 표시되며 {num("commentLength", "최근 댓글 글자 수")} 글자까지 표시됩니다.</div>
          <div className="bm-sentence">최근 공지는 {num("notices", "최근 공지 개수")} 개 표시되며 {num("noticeLength", "최근 공지 글자 수")} 글자까지 표시됩니다.</div>
          <div className="bm-sentence">글 보관함은 {num("archiveMonths", "글 보관함 개월 수")} 개월까지 표시됩니다.</div>
          <div className="bm-sentence">링크는 {num("linkLength", "링크 글자 수")} 글자까지 표시됩니다.</div>
          <div className="bm-sentence">태그는 {num("tags", "태그 개수")} 개 표시되며 <ManageSelect label="태그 순서" value={s.tagOrder} options={TAG_ORDER} onChange={(v) => { setS((x) => ({ ...x, tagOrder: v })); setSDirty(true); }} /> 으로 표시됩니다.</div>
        </div>
        <ManageSave dirty={sDirty} onSave={saveSetting} />
      </div>
    </section>
  );
}
