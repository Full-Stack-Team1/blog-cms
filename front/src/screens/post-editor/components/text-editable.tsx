// Editable text line. The DOM keeps the caret: React only writes the starting text once.
import { useEffect, useRef, type CSSProperties } from "react";

export function TextEditable({ value, placeholder, className, style, label, onChange }: {
  value: string; placeholder: string; className: string; style?: CSSProperties; label: string; onChange: (text: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current && ref.current.textContent !== value) ref.current.textContent = value; }, [value]);
  return (
    <div ref={ref} className={className} style={style} contentEditable suppressContentEditableWarning role="textbox" aria-multiline
      aria-label={label} data-placeholder={placeholder} onInput={(e) => onChange(e.currentTarget.textContent ?? "")} />
  );
}
