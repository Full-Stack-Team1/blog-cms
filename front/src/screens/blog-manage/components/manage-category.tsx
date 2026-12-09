// 카테고리 관리 (Tistory /manage/category, measured 2026-11-20): note + "자세히 보기", "8 / 500", [전체 펼치기] [전체 접기];
// "분류 전체보기" then one row per category with its post count; hovering a row shows [추가] [수정] [관리] [이동] [삭제]
// (삭제 is grey while the category still has posts). Rows can be dragged to reorder. "+ 카테고리 추가" and [변경사항 저장] below,
// then 카테고리 설정 (name length, post count, new-post mark and its days).
import { useState } from "react";
import { GripVertical } from "lucide-react";
import { icon } from "@/ui/theme";
import { CATEGORIES, ME, POSTS } from "@/dummy/blog";
import { CATEGORY_MAX, CATEGORY_SETTING, NEW_DAYS } from "@/dummy/blog-manage";
import { useBlogCtx } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageAddRow } from "./manage-add-row";
import { ManageSelect } from "./manage-select";
import { usesLocalAuth } from "@/utils/local-auth";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { categoryIdOf, myCategoryTree, saveCategories } from "@/utils/server-data";

type Cat = { id: string; name: string; children: string[] };
const SHOW = ["표시합니다", "표시하지 않습니다"] as const;
const NOT_YET = "카테고리별 관리(주제 연결·공개 설정)는 아직 만들지 않았어요 (button_action.md 8-13)";

export function ManageCategory() {
  const { b } = useBlogCtx();
  const mine = POSTS.filter((p) => p.userId === ME);
  // On the server the tree comes from GET /api/categories (top level and sub categories); a row's id is its first name.
  const [cats, setCats] = useState<Cat[]>(() => usesLocalAuth()
    ? (CATEGORIES[ME] ?? []).map((name) => ({ id: name, name, children: [] }))
    : myCategoryTree().tree.map((n) => ({ id: n.name, name: n.name, children: n.children.map((c) => c.name) })));
  // [변경사항 저장]: the whole tree (PUT /api/categories). Kept ids are renamed or moved; left-out ones are deleted.
  const save = () => {
    if (usesLocalAuth()) { setDirty(false); return; }
    const withId = (key: string, name: string) => { const id = categoryIdOf(key); return id ? { id, name } : { name }; };
    void saveCategories(cats.map((c) => ({ ...withId(c.id, c.name), children: c.children.map((ch) => withId(ch, ch)) }))).then((err) => {
      b.say(err ?? "카테고리를 저장했어요.");
      if (!err) setDirty(false);
    });
  };
  const [open, setOpen] = useState(true);
  const [editing, setEditing] = useState<{ id: string; mode: "rename" | "child"; text: string } | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [setting, setSetting] = useState({ ...CATEGORY_SETTING });
  const [settingDirty, setSettingDirty] = useState(false);
  useBlogSettings((s) => setSetting(s.category));
  const saveSetting = () => saveSettingsThen({ category: setting }, () => setSettingDirty(false), b.say);
  const count = (name: string) => mine.filter((p) => p.category === name).length;
  const total = cats.length + cats.reduce((n, c) => n + c.children.length, 0);
  const change = (fn: (cs: Cat[]) => Cat[]) => { setCats(fn); setDirty(true); };
  const commit = () => {
    if (!editing?.text.trim()) return setEditing(null);
    const text = editing.text.trim();
    change((cs) => cs.map((c) => (c.id !== editing.id ? c : editing.mode === "rename" ? { ...c, name: text } : { ...c, children: [...c.children, text] })));
    setEditing(null);
  };
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    change((cs) => { const from = cs.findIndex((c) => c.id === drag), to = cs.findIndex((c) => c.id === target); const n = [...cs]; const [m] = n.splice(from, 1); n.splice(to, 0, m); return n; });
    setDrag(null);
  };
  const setOne = <K extends keyof typeof setting>(k: K, v: (typeof setting)[K]) => { setSetting((s) => ({ ...s, [k]: v })); setSettingDirty(true); };
  return (
    <section className="bm-page">
      <ManageHead title="카테고리 관리" />
      <div className="bm-box">
        <div className="bm-box-note is-split">
          <p>카테고리 순서를 변경하고 주제 연결을 설정할 수 있습니다. <button type="button" className="bm-link" onClick={() => b.say("도움말은 서비스 공지 페이지로 가요. 아직 만들지 않았어요")}>자세히 보기</button><small>드래그 앤 드롭으로 카테고리 순서를 변경할 수 있습니다.</small></p>
          <span className="bm-count"><b>{total}</b> / {CATEGORY_MAX}</span>
          <button type="button" className="bm-box-button" onClick={() => setOpen(true)}>전체 펼치기</button>
          <button type="button" className="bm-box-button" onClick={() => setOpen(false)}>전체 접기</button>
        </div>
        <div className="bm-tree">
          <p className="bm-tree-root"><GripVertical size={icon.md} aria-hidden /> 분류 전체보기</p>
          <ul aria-label="카테고리 목록">
            {cats.map((c) => (
              <li key={c.id} draggable onDragStart={() => setDrag(c.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(c.id)} className={drag === c.id ? "is-dragging" : undefined}>
                <div className="bm-tree-row">
                  <GripVertical size={icon.md} aria-hidden />
                  {editing?.id === c.id && editing.mode === "rename"
                    ? <input autoFocus value={editing.text} aria-label="카테고리 이름" onChange={(e) => setEditing({ ...editing, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(null); }} onBlur={commit} />
                    : <span>{c.name} <small>({count(c.name)})</small></span>}
                  <span className="bm-tree-actions">
                    <button type="button" className="bm-box-button" onClick={() => setEditing({ id: c.id, mode: "child", text: "" })}>추가</button>
                    <button type="button" className="bm-box-button" onClick={() => setEditing({ id: c.id, mode: "rename", text: c.name })}>수정</button>
                    <button type="button" className="bm-box-button" onClick={() => b.say(NOT_YET)}>관리</button>
                    <button type="button" className="bm-box-button" onClick={() => b.say("행을 끌어서 원하는 위치로 옮겨 주세요")}>이동</button>
                    <button type="button" className="bm-box-button" disabled={count(c.name) > 0} onClick={() => change((cs) => cs.filter((x) => x.id !== c.id))}>삭제</button>
                  </span>
                </div>
                {open && (c.children.length > 0 || (editing?.id === c.id && editing.mode === "child")) && (
                  <ul className="bm-tree-children">
                    {c.children.map((ch) => <li key={ch}><div className="bm-tree-row"><GripVertical size={icon.md} aria-hidden /><span>{ch} <small>(0)</small></span></div></li>)}
                    {editing?.id === c.id && editing.mode === "child" && (
                      <li><div className="bm-tree-row"><input autoFocus value={editing.text} placeholder="카테고리 이름" aria-label="하위 카테고리 이름" onChange={(e) => setEditing({ ...editing, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(null); }} onBlur={commit} /></div></li>
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <ManageAddRow label="카테고리 추가" fields={["카테고리 이름"]} count={total} max={CATEGORY_MAX} onAdd={([name]) => change((cs) => [...cs, { id: `${name}-${cs.length}`, name, children: [] }])} />
        </div>
        <ManageSave dirty={dirty} onSave={save} />
      </div>

      <ManageHead title="카테고리 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">카테고리명이 <input className="bm-num" type="number" value={setting.nameLength} aria-label="카테고리명 표시 글자 수" onChange={(e) => setOne("nameLength", Number(e.target.value))} /> 글자까지 표시됩니다.</div>
          <div className="bm-sentence">카테고리별 글 수를 <ManageSelect label="카테고리별 글 수" value={setting.showCount ? SHOW[0] : SHOW[1]} options={SHOW} onChange={(v) => setOne("showCount", v === SHOW[0])} /></div>
          <div className="bm-sentence">카테고리에 새 글 발행 여부를 <ManageSelect label="새 글 발행 여부" value={setting.showNew ? SHOW[0] : SHOW[1]} options={SHOW} onChange={(v) => setOne("showNew", v === SHOW[0])} /></div>
          {setting.showNew && <div className="bm-sentence is-sub"><ManageSelect label="새 글 표시 기간" value={`${setting.newDays}일`} options={NEW_DAYS.map((d) => `${d}일`)} onChange={(v) => setOne("newDays", Number.parseInt(v, 10))} /> 이내에 발행된 글이 있으면 새 글 여부를 표시합니다.</div>}
        </div>
        <ManageSave dirty={settingDirty} onSave={saveSetting} />
      </div>
    </section>
  );
}
