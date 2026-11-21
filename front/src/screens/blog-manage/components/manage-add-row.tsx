// The dashed "+ 카테고리 추가" / "+ 메뉴 추가" / "+ 링크 추가" row. Pressing it turns into input boxes with [취소] [추가]
// (measured on 나의 링크: "url을 입력해주세요" · "이름"); [추가] is grey until the boxes are filled. "8 / 500" sits on the right.
import { useState } from "react";
import { Plus } from "lucide-react";
import { icon } from "@/ui/theme";

export function ManageAddRow({ label, fields, onAdd, count, max }: {
  label: string; fields: string[]; onAdd: (values: string[]) => void; count?: number; max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<string[]>(fields.map(() => ""));
  const reset = () => { setOpen(false); setValues(fields.map(() => "")); };
  const ready = values.every((v) => v.trim());
  return (
    <div className="bm-add">
      {open ? (
        <form className="bm-add-form" onSubmit={(e) => { e.preventDefault(); if (!ready) return; onAdd(values.map((v) => v.trim())); reset(); }}>
          {fields.map((f, i) => (
            <input key={f} autoFocus={i === 0} value={values[i]} placeholder={f} aria-label={f} onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))} />
          ))}
          <span className="bm-add-buttons">
            <button type="button" className="bm-box-button" onClick={reset}>취소</button>
            <button type="submit" className="bm-box-button" disabled={!ready}>추가</button>
          </span>
        </form>
      ) : (
        <button type="button" className="bm-add-open" onClick={() => setOpen(true)}>
          <Plus size={icon.md} aria-hidden /> {label}
          {max !== undefined && <small><b>{count}</b> / {max}</small>}
        </button>
      )}
    </div>
  );
}
