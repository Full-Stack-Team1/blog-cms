// 메뉴 and 나의 링크 (Tistory /manage/design/menu, /manage/link/my, measured 2026-11-20): note (+ "0 / 100" on 나의 링크), a list
// of draggable rows (✕ to take one out), the dashed "+ 메뉴 추가" / "+ 링크 추가" row, and [미리보기 ↗] (메뉴) + [변경사항 저장].
// Saved with PUT /api/blog/menu { items } and PUT /api/blog/links { items: [{ url, name }] } (button_action.md 8-13).
import { useState } from "react";
import { GripVertical, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { putSettingsThen, useBlogSettings, type BlogLink } from "@/utils/blog-settings";
import { BAD_ADDRESS, webAddress } from "@/utils/web-address";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageAddRow } from "./manage-add-row";

/** One row: the menu name, or a link shown as "이름 (주소)". */
type Row = { label: string; link?: BlogLink };
const linkRow = (link: BlogLink): Row => ({ label: `${link.name} (${link.url})`, link });

export function ManageOrderableList({ kind, title, note, items, addLabel, fields, max, preview }: {
  kind: "menu" | "links"; title: string; note: string; items: string[]; addLabel: string; fields: string[]; max?: number; preview?: boolean;
}) {
  const { b } = useBlogCtx();
  const [rows, setRows] = useState<Row[]>(() => items.map((label) => ({ label })));
  const [drag, setDrag] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  useBlogSettings((s) => setRows(kind === "menu" ? s.menu.map((label) => ({ label })) : s.links.map(linkRow)));
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    setRows((r) => {
      const moved = r.find((x) => x.label === drag);
      if (!moved) return r;
      const n = r.filter((x) => x.label !== drag);
      n.splice(n.findIndex((x) => x.label === target), 0, moved);
      return n;
    });
    setDrag(null); setDirty(true);
  };
  // 링크 fields are [url, name]; 메뉴 has the name only.
  const add = (v: string[]) => {
    // 나의 링크는 http(s) 주소만 (유저 시나리오 C15 문제 3). 앞부분 없이 적으면 https://를 붙인다.
    const url = kind === "links" ? webAddress(v[0] ?? "") : "";
    if (url === null) { b.say(BAD_ADDRESS); return; }
    if (kind === "links" && !v[1]?.trim()) { b.say("링크 이름을 입력해 주세요."); return; }
    setRows((x) => [...x, kind === "links" ? linkRow({ url, name: v[1].trim() }) : { label: v[0] }]); setDirty(true);
  };
  const save = () => {
    const done = () => setDirty(false);
    if (kind === "menu") putSettingsThen({ path: "/api/blog/menu", body: { items: rows.map((r) => r.label) } }, done, b.say);
    else putSettingsThen({ path: "/api/blog/links", body: { items: rows.flatMap((r) => (r.link ? [r.link] : [])) } }, done, b.say);
  };
  return (
    <section className="bm-page">
      <ManageHead title={title} />
      <div className="bm-box">
        <div className="bm-box-note is-split">
          <p>{note}<small>드래그 앤 드롭으로 {max ? "위치를 조절할" : "메뉴 위치를 변경할"} 수 있습니다.</small></p>
          {max !== undefined && <span className="bm-count"><b>{rows.length}</b> / {max}</span>}
        </div>
        <div className="bm-tree">
          {rows.length > 0 && (
            <ul aria-label={`${title} 목록`}>
              {rows.map(({ label: r }) => (
                <li key={r} draggable onDragStart={() => setDrag(r)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(r)} className={drag === r ? "is-dragging" : undefined}>
                  <div className="bm-tree-row">
                    <GripVertical size={icon.md} aria-hidden /><span>{r}</span>
                    <span className="bm-tree-actions"><button type="button" className="bm-icon-button" aria-label={`${r} 빼기`} onClick={() => { setRows((x) => x.filter((y) => y.label !== r)); setDirty(true); }}><X size={icon.sm} aria-hidden /></button></span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <ManageAddRow label={addLabel} fields={fields} onAdd={add} />
        </div>
        <ManageSave dirty={dirty} preview={preview} onSave={save} />
      </div>
    </section>
  );
}
