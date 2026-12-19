// Lists and small windows that open under row 2 toolbar buttons (as in the Naver editor).
import { useState } from "react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Check } from "lucide-react";
import { EDITOR_PALETTE, icon } from "@/ui/theme";
import type { PostEditorState, TextStyle } from "@/hooks/use-post-editor";
import { BAD_ADDRESS, webAddress } from "@/utils/web-address";
import { applyLink, applyTextStyle } from "./apply-style";
import {
  FONT_FAMILY, fontLabel, FONTS, FORMATS, LISTS, SPECIAL_LETTERS, TABLE_BORDER_KEY, TABLE_BORDERS, TABLE_STYLES, TEXT_ARRANGE, type MenuKey,
} from "@/utils/post-editor-config";

const ALIGN_OPTIONS = [
  { value: "left", label: "왼쪽 정렬", Icon: AlignLeft }, { value: "center", label: "가운데 정렬", Icon: AlignCenter },
  { value: "right", label: "오른쪽 정렬", Icon: AlignRight }, { value: "justify", label: "양끝 정렬", Icon: AlignJustify },
];

export function PropertyMenu({ s, menu }: { s: PostEditorState; menu: MenuKey }) {
  const [tab, setTab] = useState(0);
  const [url, setUrl] = useState("");
  const pick = (patch: Partial<TextStyle>) => { applyTextStyle(s, patch); s.setMenu(null); };
  const list = (values: readonly string[], field: keyof TextStyle) => (
    <ul className={`pe-menu-list is-${menu}`} role="listbox">
      {values.map((v) => {
        const on = s.style[field] === v;
        return (
          <li key={v}>
            <button type="button" role="option" aria-selected={on} className={on ? "is-selected" : undefined}
              style={field === "font" ? { fontFamily: FONT_FAMILY[v] } : undefined} onClick={() => pick({ [field]: v })}>
              {field === "font" ? fontLabel(v) : v}{on && <span className="pe-sr">선택됨</span>}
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
          const address = webAddress(url);
          if (!address) return s.say(BAD_ADDRESS);
          if (!applyLink(s, address, url.trim())) return s.say("링크를 넣을 글을 먼저 눌러 주세요.");
          s.setMenu(null);
        }}>
          <input autoFocus value={url} placeholder="예) www.naver.com" aria-label="링크 주소" onChange={(e) => setUrl(e.target.value)} />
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
      return <TableBorderLayer s={s} />;
    case "textArrange":
      return list(TEXT_ARRANGE, "align");
    case "resize":
      return <ResizeLayer s={s} />;
    default:
      return null;
  }
}

/** 표 테두리 (A2): 고른 선 모양·색을 [확인]에서 표에 저장한다(table.border·borderColor). */
function TableBorderLayer({ s }: { s: PostEditorState }) {
  const nameOf = (key?: string) => TABLE_BORDERS.find((b) => TABLE_BORDER_KEY[b] === key) ?? TABLE_BORDERS[0];
  const [shape, setShape] = useState<string>(nameOf(s.current?.border));
  const [color, setColor] = useState(s.current?.borderColor || "");
  return (
    <div className="pe-layer pe-table-border" role="dialog" aria-label="표 테두리">
      <strong>표 테두리</strong>
      <div className="pe-layer-row">
        <select aria-label="선 모양" value={shape} onChange={(e) => setShape(e.target.value)}>{TABLE_BORDERS.map((b) => <option key={b}>{b}</option>)}</select>
        <input type="color" aria-label="선 색" defaultValue={color || undefined} onChange={(e) => setColor(e.target.value)} />
      </div>
      <button type="button" className="pe-layer-confirm" onClick={() => {
        if (s.current) s.update(s.current.id, { border: TABLE_BORDER_KEY[shape as keyof typeof TABLE_BORDER_KEY], borderColor: color });
        s.setMenu(null);
      }}>확인</button>
    </div>
  );
}

/** 사진 원래 크기(편집기에 그려진 img에서 읽는다). */
function naturalSize(id: string): { w: number; h: number } | null {
  const img = document.querySelector<HTMLImageElement>(`[data-block="${CSS.escape(id)}"] img`);
  return img?.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null;
}

/**
 * 사진 크기 (A6): 너비를 바꾸면 높이는 원래 비율대로 따라간다. [확인]은 이 사진(또는 "모든사진 적용"이면 글의 사진 전부)에,
 * [초기화]는 크기를 지워 칸 너비에 맞춘다. 저장은 image.width·height.
 */
function ResizeLayer({ s }: { s: PostEditorState }) {
  const id = s.current?.id ?? "";
  const nat = naturalSize(id);
  const start = { w: s.current?.width ?? nat?.w ?? 400, h: s.current?.height ?? nat?.h ?? 300 };
  const [w, setW] = useState(String(start.w));
  const [h, setH] = useState(String(start.h));
  const [all, setAll] = useState(false);
  const ratio = nat ? nat.h / nat.w : start.h / start.w;
  const ok = (v: string) => /^\d{1,5}$/.test(v) && Number(v) >= 1 && Number(v) <= 10_000;
  const targets = () => (all ? s.blocks.filter((b) => b.type === "image").map((b) => b.id) : id ? [id] : []);
  return (
    <div className="pe-layer pe-resize" role="dialog" aria-label="크기 변경">
      <div className="pe-layer-row">
        <label><span>W</span><input value={w} inputMode="numeric" aria-label="너비" onChange={(e) => { setW(e.target.value); if (ok(e.target.value)) setH(String(Math.round(Number(e.target.value) * ratio))); }} /></label>
        <label><span>H</span><input value={h} inputMode="numeric" aria-label="높이" onChange={(e) => { setH(e.target.value); if (ok(e.target.value)) setW(String(Math.round(Number(e.target.value) / ratio))); }} /></label>
      </div>
      <div className="pe-layer-row">
        <label className="pe-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> 모든사진 적용</label>
        <button type="button" className="pe-link-button" onClick={() => {
          for (const t of targets()) s.update(t, { width: undefined, height: undefined });
          s.say("사진 크기를 처음대로 되돌렸어요.");
          s.setMenu(null);
        }}>초기화</button>
      </div>
      <button type="button" className="pe-layer-confirm" onClick={() => {
        if (!ok(w) || !ok(h)) return s.say("너비·높이는 1부터 10000 사이 숫자로 적어 주세요.");
        for (const t of targets()) {
          const n = naturalSize(t);
          const width = Number(w);
          s.update(t, { width, height: all && n ? Math.round(width * (n.h / n.w)) : Number(h) });
        }
        s.setMenu(null);
      }}>확인</button>
    </div>
  );
}
