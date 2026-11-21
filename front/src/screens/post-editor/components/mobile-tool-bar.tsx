// Fixed tool row at the bottom on phones (Naver blog app capture): 📷 photo, T text, ≡ paragraph, ··· more | theme, save | count.
// The chosen tool's panel opens right under the row (more = 4-column grid) and the open tool is highlighted.
import { useRef, useState } from "react";
import { AlignLeft, Camera, Ellipsis, Moon, Sun, Type } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { DRAFT_COUNT } from "@/dummy/post-editor";
import { PropertyToolbar } from "./property-toolbar";
import { MobileToolsPanel } from "./mobile-tools-panel";
import { MobileParagraphPanel } from "./mobile-paragraph-panel";

type Panel = "text" | "paragraph" | "tools" | null;
const IMAGE_TYPES = "image/jpeg,image/png,image/gif,image/webp,image/heic";
/** Saved drafts. Stays 0 until 임시저장 is connected (button_action.md 1-2). */

export function MobileToolBar({ s, dark, onDark }: { s: PostEditorState; dark: boolean; onDark: (dark: boolean) => void }) {
  const [panel, setPanel] = useState<Panel>(null);
  const picker = useRef<HTMLInputElement>(null);
  const toggle = (p: Exclude<Panel, null>) => { s.setMenu(null); setPanel(panel === p ? null : p); };
  const tool = (p: Exclude<Panel, null>, label: string, Icon: typeof Type) => (
    <button type="button" className={`pe-m-tool${panel === p ? " is-on" : ""}`} aria-label={label} aria-expanded={panel === p} onClick={() => toggle(p)}>
      <Icon size={icon.xxl} aria-hidden />
    </button>
  );
  return (
    <div className="pe-m-bottom">
      <div className="pe-m-toolbar">
        <input ref={picker} type="file" accept={IMAGE_TYPES} multiple hidden onChange={(e) => { s.addImages(e.target.files); e.target.value = ""; }} />
        <button type="button" className="pe-m-tool" aria-label="사진" onClick={() => picker.current?.click()}><Camera size={icon.xxl} aria-hidden /></button>
        {tool("text", "글자 서식", Type)}
        {tool("paragraph", "문단 서식", AlignLeft)}
        {tool("tools", "더보기", Ellipsis)}
        <span className="pe-grow" />
        <button type="button" className="pe-m-tool is-small" aria-pressed={dark} aria-label={dark ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기"} onClick={() => onDark(!dark)}>
          {dark ? <Sun size={icon.lg} aria-hidden /> : <Moon size={icon.lg} aria-hidden />}
        </button>
        <button type="button" className="pe-m-save" onClick={() => s.say("저장은 아직 서버에 연결되지 않았어요 (button_action.md 1-2)")}>저장</button>
        <button type="button" className="pe-m-count" aria-label={`임시저장된 글 보기, ${DRAFT_COUNT}개`} onClick={() => s.setPopup("temp")}>{DRAFT_COUNT}</button>
      </div>
      {panel === "text" && <div className="pe-m-panel is-text"><PropertyToolbar s={s} /></div>}
      {panel === "paragraph" && <MobileParagraphPanel s={s} />}
      {panel === "tools" && <MobileToolsPanel s={s} onDone={() => setPanel(null)} />}
    </div>
  );
}
