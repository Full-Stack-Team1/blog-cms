// Round button bottom right (NAVER-UI 3-23): switch view (PC → mobile → tablet). Help was left out (Tistory has none).
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";

const VIEW = {
  pc: { Icon: Monitor, label: "PC 화면" },
  mobile: { Icon: Smartphone, label: "모바일 화면" },
  tablet: { Icon: Tablet, label: "테블릿 화면" },
} as const;

export function EditorUtils({ s }: { s: PostEditorState }) {
  const { Icon, label } = VIEW[s.view];
  const showText = s.view !== "pc";
  return (
    <ul className="pe-utils">
      <li>
        {showText && <span className="pe-utils-text">{label}</span>}
        <button type="button" className="pe-util-button" aria-label={label} onClick={s.nextView}><Icon size={icon.lg} aria-hidden /></button>
      </li>
    </ul>
  );
}
