// Lists and small windows that open under row 2 toolbar buttons (as in the Naver editor).
import { useState } from "react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Check } from "lucide-react";
import { EDITOR_PALETTE, icon } from "@/ui/theme";
import { RESIZE_START } from "@/dummy/post-editor";
import type { PostEditorState, TextStyle } from "@/hooks/use-post-editor";
import {
  FONT_FAMILY, FONTS, FORMATS, LISTS, SPECIAL_LETTERS, TABLE_BORDERS, TABLE_STYLES, TEXT_ARRANGE, type MenuKey,
} from "@/utils/post-editor-config";

const ALIGN_OPTIONS = [
  { value: "left", label: "왼쪽 정렬", Icon: AlignLeft }, { value: "center", label: "가운데 정렬", Icon: AlignCenter },
  { value: "right", label: "오른쪽 정렬", Icon: AlignRight }, { value: "justify", label: "양끝 정렬", Icon: AlignJustify },
];

export function PropertyMenu({ s, menu }: { s: PostEditorState; menu: MenuKey }) {
  const [tab, setTab] = useState(0);
  const [url, setUrl] = useState("");
  const pick = (patch: Partial<TextStyle>) => { s.setStyle({ ...s.style, ...patch }); s.setMenu(null); };
  const list = (values: readonly string[], field: keyof TextStyle) => (
    <ul className={`pe-menu-list is-${menu}`} role="listbox">
      {values.map((v) => {
        const on = s.style[field] === v;
        return (
          <li key={v}>
            <button type="button" role="option" aria-selected={on} className={on ? "is-selected" : undefined}
              style={field === "font" ? { fontFamily: FONT_FAMILY[v] } : undefined} onClick={() => pick({ [field]: v })}>
              {v}{on && <span className="pe-sr">선택됨</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );

  switch (menu) {
    case "format": return list(FORMATS, "format");
    case "font": return list(FONTS, "font");
    case "list": return list(LISTS, "list");
    case "align":
      return (
        <div className="pe-menu-row" role="listbox">
          {ALIGN_OPTIONS.map(({ value, label, Icon }) => (
            <button key={value} type="button" role="option" aria-selected={s.style.align === value} aria-label={label}
              className={s.style.align === value ? "is-selected" : ""} onClick={() => pick({ align: value })}>
              <Icon size={icon.lg} aria-hidden />
            </button>
          ))}
        </div>
      );
    case "fontColor": case "bgColor": case "cellBg": {
      const field = menu === "fontColor" ? "fontColor" : "bgColor";
      return (
        <div className="pe-palette" role="dialog" aria-label={menu === "fontColor" ? "글자색" : "배경색"}>
          <button type="button" className="pe-palette-none" onClick={() => pick({ [field]: "" })}>색상 없음</button>
          <div className="pe-palette-grid">
            {EDITOR_PALETTE.map((c) => (
              <button key={c} type="button" className="pe-swatch" style={{ background: c }} aria-label={c} onClick={() => pick({ [field]: c })}>
                {s.style[field] === c && <Check size={icon.xs} aria-hidden />}
              </button>
            ))}
          </div>
          <label className="pe-palette-custom">
            <span>새로운 색상 지정</span>
            <input type="color" aria-label="새로운 색상 지정" onChange={(e) => pick({ [field]: e.target.value })} />
          </label>
        </div>
      );
    }
    case "special":
      return (
        <div className="pe-special" role="dialog" aria-label="특수문자">
          <div className="pe-special-tabs" role="tablist">
            {SPECIAL_LETTERS.map((g, i) => (
              <button key={g.name} type="button" role="tab" aria-selected={tab === i} className={tab === i ? "is-selected" : ""} onClick={() => setTab(i)}>{g.name}</button>
            ))}
          </div>
          <div className="pe-special-grid">
            {SPECIAL_LETTERS[tab].chars.map((c) => (
              <button key={c} type="button" onClick={() => { document.execCommand?.("insertText", false, c); s.setMenu(null); }}>{c}</button>
            ))}
          </div>
        </div>
      );
    case "link":
      return (
        <form className="pe-link-layer" onSubmit={(e) => {
          e.preventDefault();
          if (!/^https?:\/\/\S+$/.test(url)) return s.say("올바른 URL을 입력해 주세요.");
          document.execCommand?.("createLink", false, url);
          s.setMenu(null);
        }}>
          <input autoFocus value={url} placeholder="URL을 입력하세요." aria-label="링크 주소" onChange={(e) => setUrl(e.target.value)} />
          <button type="submit">확인</button>
        </form>
      );
    case "tableStyle":
      return (
        <div className="pe-table-styles" role="listbox">
          {TABLE_STYLES.map((t, i) => {
            const on = (s.current?.variant || "default") === (i ? t : "default");
            return (
              <button key={t} type="button" role="option" aria-selected={on} className={`pe-table-style is-${i}${on ? " is-selected" : ""}`}
                onClick={() => { if (s.current) s.update(s.current.id, { variant: i ? t : "default" }); s.setMenu(null); }}>
                <span className="pe-sr">{t}{on && " 선택됨"}</span>
              </button>
            );
          })}
        </div>
      );
    case "tableBorder":
      return (
        <div className="pe-layer pe-table-border" role="dialog" aria-label="표 테두리">
          <strong>표 테두리</strong>
          <div className="pe-layer-row">
            <select aria-label="선 모양" defaultValue={TABLE_BORDERS[0]}>{TABLE_BORDERS.map((b) => <option key={b}>{b}</option>)}</select>
            <input type="color" aria-label="선 색" />
          </div>
          <button type="button" className="pe-layer-confirm" onClick={() => s.setMenu(null)}>확인</button>
        </div>
      );
    case "textArrange":
      return list(TEXT_ARRANGE, "align");
    case "resize":
      return (
        <div className="pe-layer pe-resize" role="dialog" aria-label="크기 변경">
          <div className="pe-layer-row">
            <label><span>W</span><input defaultValue={RESIZE_START.w} inputMode="numeric" aria-label="너비" /></label>
            <label><span>H</span><input defaultValue={RESIZE_START.h} inputMode="numeric" aria-label="높이" /></label>
          </div>
          <div className="pe-layer-row">
            <label className="pe-check"><input type="checkbox" /> 모든사진 적용</label>
            <button type="button" className="pe-link-button">초기화</button>
          </div>
          <button type="button" className="pe-layer-confirm" onClick={() => s.setMenu(null)}>확인</button>
        </div>
      );
    default:
      return null;
  }
}
