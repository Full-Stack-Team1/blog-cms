// 글자를 그대로 보여 준다
import type { ReactNode } from "react";

// Streamdown (streaming markdown) stand-in (#128): shows the text as it is.
export function Streamdown({ children, className }: { children?: ReactNode; className?: string }) {
  return <div className={className ?? "whitespace-pre-wrap"}>{children}</div>;
}
