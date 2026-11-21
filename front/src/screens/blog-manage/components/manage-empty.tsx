// Empty list in Tistory 관리: a grey round icon ("!" for content, a magnifier for comments), one line and an optional underlined link.
import type { ReactNode } from "react";
import { Info, Search } from "lucide-react";
import { icon } from "@/ui/theme";

export function ManageEmpty({ text, kind = "info", children }: { text: string; kind?: "info" | "search"; children?: ReactNode }) {
  const Icon = kind === "info" ? Info : Search;
  return (
    <div className="bm-empty">
      <span className="bm-empty-icon" aria-hidden><Icon size={icon.heroLg} /></span>
      <p>{text}</p>
      {children}
    </div>
  );
}
