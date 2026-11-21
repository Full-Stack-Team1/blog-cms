// 메뉴 and 나의 링크 (Tistory /manage/design/menu, /manage/link/my, measured 2026-11-20): note (+ "0 / 100" on 나의 링크), a list
// of draggable rows (✕ to take one out), the dashed "+ 메뉴 추가" / "+ 링크 추가" row, and [미리보기 ↗] (메뉴) + [변경사항 저장].
import { useState } from "react";
import { GripVertical, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageAddRow } from "./manage-add-row";

export function ManageOrderableList({ title, note, items, addLabel, fields, max, preview }: {
  title: string; note: string; items: string[]; addLabel: string; fields: string[]; max?: number; preview?: boolean;
}) {
  const [rows, setRows] = useState(items);
  const [drag, setDrag] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    setRows((r) => { const n = r.filter((x) => x !== drag); n.splice(n.indexOf(target), 0, drag); return n; });
    setDrag(null); setDirty(true);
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
              {rows.map((r) => (
                <li key={r} draggable onDragStart={() => setDrag(r)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(r)} className={drag === r ? "is-dragging" : undefined}>
                  <div className="bm-tree-row">
                    <GripVertical size={icon.md} aria-hidden /><span>{r}</span>
                    <span className="bm-tree-actions"><button type="button" className="bm-icon-button" aria-label={`${r} 빼기`} onClick={() => { setRows((x) => x.filter((y) => y !== r)); setDirty(true); }}><X size={icon.sm} aria-hidden /></button></span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <ManageAddRow label={addLabel} fields={fields} onAdd={(v) => { setRows((x) => [...x, v.length > 1 ? `${v[1]} (${v[0]})` : v[0]]); setDirty(true); }} />
        </div>
        <ManageSave dirty={dirty} preview={preview} onSave={() => setDirty(false)} />
      </div>
    </section>
  );
}
