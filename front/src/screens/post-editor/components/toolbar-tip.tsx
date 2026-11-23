// Dark tooltip under a toolbar button: appears 0.85s after hovering (CSS .pe-tip).
export function ToolbarTip({ text }: { text: string }) {
  return <span className="pe-tip" role="tooltip">{text}</span>;
}
