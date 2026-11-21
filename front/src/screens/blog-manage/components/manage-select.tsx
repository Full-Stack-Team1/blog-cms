// The boxed picker Tistory 관리 uses inside sentences ("글쓰기 시 기본으로 저장할 글 상태는 [비공개 ▾] 로 설정합니다."):
// a box with ▾; the list opens under it and the chosen value is in the accent colour.
import { useCallback, useState } from "react";
import { useOutsideClose } from "@/hooks/use-outside-close";

export function ManageSelect<T extends string | number>({ value, options, onChange, label, wide }: {
  value: T; options: readonly T[]; onChange: (v: T) => void; label: string; wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutsideClose<HTMLDivElement>(open, close);
  return (
    <div ref={ref} className={`bm-select${wide ? " is-wide" : ""}`}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${value}`} onClick={() => setOpen(!open)}>
        <span>{value}</span><i className={open ? "is-up" : undefined} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o}><button type="button" role="option" aria-selected={o === value} onClick={() => { onChange(o); close(); }}>{o}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
