// Dark tooltip under a toolbar button: appears 0.85s after hovering (NAVER-UI 2절, CSS .pe-tip).
export function ToolbarTip({ text }: { text: string }) {
  return <span className="pe-tip" role="tooltip">{text}</span>;
}
