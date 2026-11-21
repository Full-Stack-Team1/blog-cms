// Row 2 property toolbar (NAVER-UI 3·3-1): buttons for the chosen block type. Lists and windows are PropertyMenu.
import { useRef } from "react";
import { icon } from "@/ui/theme";
import type { PostEditorState, TextMarks } from "@/hooks/use-post-editor";
import { ALIGN_ICONS, HIGHLIGHT_ICON, PROP_ITEMS, type Align, type PropItem } from "@/utils/post-editor-config";
import { GroupButtons } from "./group-buttons";
import { PropertyMenu } from "./property-menu";
import { ToolbarTip } from "./toolbar-tip";

/** Browser text commands for the marks; the saved document format is the team's choice (button_action.md 2-2). */
const COMMAND: Partial<Record<keyof TextMarks, string>> = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" };

export function PropertyToolbar({ s }: { s: PostEditorState }) {
  const replacePicker = useRef<HTMLInputElement>(null);
  const items = PROP_ITEMS[s.selectedType];
  const block = s.current;
  const selectLabel = (menu: "format" | "font") =>
    menu === "format" ? (block?.type === "quotation" ? "인용구" : s.style.format) : s.style.font;

  const toggleMark = (key: keyof TextMarks) => {
    const cmd = COMMAND[key];
    if (cmd && typeof document.execCommand === "function") document.execCommand(cmd);
    s.setMarks({ ...s.marks, [key]: !s.marks[key] });
  };
  const action = (key: string) => {
    s.setMenu(null);
    if (key === "speller") return s.setSpellcheck(true);
    if (key === "photoEdit") return s.setPopup("photoEditor");
    if (key === "placeEdit") return s.setPopup("place");
    if (key === "replace") return replacePicker.current?.click();
    s.say("이 버튼은 아직 연결되지 않았어요 (button_action.md 2절)");
  };

  const render = (item: PropItem, i: number) => {
    switch (item.kind) {
      case "sep": return <li key={`sep${i}`} className="pe-prop-sep" aria-hidden><span /></li>;
      case "select": {
        const open = s.menu === item.menu;
        return (
          <li key={item.menu} className={`pe-prop-item pe-prop-select-item is-${item.menu}`}>
            <button type="button" className={`pe-prop-select${open ? " is-activated" : ""}`} aria-expanded={open} onClick={() => s.toggleMenu(item.menu)}>
              <span className="pe-prop-select-label">{selectLabel(item.menu)}</span><ToolbarTip text={item.tip} />
            </button>
            {open && <PropertyMenu s={s} menu={item.menu} />}
          </li>
        );
      }
      case "toggle": {
        const Icon = item.icon, on = s.marks[item.key];
        return (
          <li key={item.key} className="pe-prop-item">
            <button type="button" className={`pe-prop-toggle${on ? " is-selected" : ""}`} aria-pressed={on} aria-label={item.tip} onClick={() => toggleMark(item.key)}>
              <Icon size={icon.lg} aria-hidden /><ToolbarTip text={on ? item.tip.replace("적용", "해제") : item.tip} />
            </button>
          </li>
        );
      }
      case "color": {
        const open = s.menu === item.menu, value = item.menu === "fontColor" ? s.style.fontColor : s.style.bgColor;
        const Icon = HIGHLIGHT_ICON;
        return (
          <li key={item.menu} className="pe-prop-item">
            <button type="button" className={`pe-prop-color is-${item.menu}${open ? " is-activated" : ""}`} aria-expanded={open} aria-label={item.tip} onClick={() => s.toggleMenu(item.menu)}>
              {item.menu === "fontColor" ? <span className="pe-font-color-icon" aria-hidden>가</span> : <Icon size={icon.md} aria-hidden />}
              <span className="pe-color-bar" style={{ background: value || undefined }} aria-hidden />
              <ToolbarTip text={item.tip} />
            </button>
            {open && <PropertyMenu s={s} menu={item.menu} />}
          </li>
        );
      }
      case "menu": {
        const open = s.menu === item.menu;
        const Icon = item.menu === "align" ? ALIGN_ICONS[(s.style.align as Align) in ALIGN_ICONS ? (s.style.align as Align) : "left"] : item.icon;
        return (
          <li key={item.menu + i} className="pe-prop-item">
            <button type="button" className={`pe-prop-button${item.text ? " has-text" : ""}${open ? " is-activated" : ""}`} aria-expanded={open} aria-label={item.tip} onClick={() => s.toggleMenu(item.menu)}>
              <Icon size={icon.lg} aria-hidden />{item.text && <span className="pe-prop-text">{item.text}</span>}<ToolbarTip text={item.tip} />
            </button>
            {open && <PropertyMenu s={s} menu={item.menu} />}
          </li>
        );
      }
      case "action": {
        const Icon = item.icon;
        return (
          <li key={item.key} className="pe-prop-item">
            <button type="button" className={`pe-prop-button${item.text ? " has-text" : ""}`} aria-label={item.tip} onClick={() => action(item.key)}>
              <Icon size={icon.lg} aria-hidden />{item.text && <span className="pe-prop-text">{item.text}</span>}<ToolbarTip text={item.tip} />
            </button>
          </li>
        );
      }
      case "group": return <GroupButtons key={item.key} group={item.key} block={block} onPick={(patch) => block && s.update(block.id, patch)} />;
    }
  };

  return (
    <ul className={`pe-prop-toolbar is-${s.selectedType}`} aria-label="서식 도구">
      <input ref={replacePicker} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        if (f && block) s.update(block.id, { src: URL.createObjectURL(f), sub: f.name });
        e.target.value = "";
      }} />
      {items.map(render)}
    </ul>
  );
}
