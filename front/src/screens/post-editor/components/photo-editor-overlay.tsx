// Photo editor "SmartEditor" (NAVER-UI 3-31·3-36): covers the screen, top bar (cancel, done), 10 tools down the right,
// a panel per tool, and the image strip at the bottom (undo, redo, original, apply to all, save).
import { useState } from "react";
import {
  Brush, Crop, Frame, Grid2x2, Image as ImageIcon, Languages, Paperclip, PenTool, Redo2, RotateCcw, Save, Scaling, Settings, SlidersHorizontal, Smile, Type, Undo2,
} from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { CROP_RATIOS, FRAMES, PHOTO_TOOLS, RESIZE_PRESETS } from "@/utils/post-editor-config";

const TOOL_ICONS = [Scaling, Crop, SlidersHorizontal, Brush, Frame, PenTool, Grid2x2, Type, Smile, Paperclip];
const SIGNS = ["이미지", "텍스트", "템플릿", "없음"];
/** 서명 starts on 없음. */
const NO_SIGN = SIGNS.indexOf("없음");
/** Text decoration samples in the 텍스트 panel. */
const TEXT_STYLE_COUNT = 12;
/** 자르기 starts on 자유. */
const FREE_CROP = CROP_RATIOS.indexOf("자유");
const STICKER_TABS = ["전체", "감정", "꾸미기", "기념일", "시즈널"];

export function PhotoEditorOverlay({ s }: { s: PostEditorState }) {
  const [tool, setTool] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [changed, setChanged] = useState(false);
  const photo = s.current?.type === "image" ? s.current : s.blocks.find((b) => b.type === "image");
  const choose = (list: readonly string[], selected = 0) => (
    <div className="pe-photo-options">
      {list.map((t, i) => <button key={t} type="button" className={i === selected ? "is-selected" : ""} onClick={() => setChanged(true)}>{t}</button>)}
    </div>
  );
  const panel = () => {
    switch (PHOTO_TOOLS[tool]) {
      case "크기": return <><button type="button" className="pe-photo-wide is-selected">{size ? `원본 ${size.w} x ${size.h}` : "원본"}</button>{choose(RESIZE_PRESETS, -1)}</>;
      case "자르기": return <>{choose(CROP_RATIOS, FREE_CROP)}<div className="pe-photo-actions"><button type="button">재설정</button><button type="button" className="is-primary" onClick={() => setChanged(true)}>적용</button></div></>;
      case "필터": return <><input type="range" aria-label="필터 강도" onChange={() => setChanged(true)} />{choose(["모든 사진", "사진 선택"])}</>;
      case "보정": return <><input type="range" aria-label="밝기" onChange={() => setChanged(true)} /><button type="button">재설정</button></>;
      case "액자": return choose(FRAMES);
      case "서명": return choose(SIGNS, NO_SIGN);
      case "모자이크": return <>{choose(["사각", "원"])}<input type="range" aria-label="모자이크 세기" /></>;
      case "텍스트": return <div className="pe-photo-grid">{Array.from({ length: TEXT_STYLE_COUNT }, (_, i) => <button key={i} type="button" aria-label={`글자 꾸밈 ${i + 1}`} />)}</div>;
      case "스티커": return choose(STICKER_TABS);
      default: return <p className="pe-panel-empty">클립 기능은 아직 연결되지 않았어요.</p>;
    }
  };
  return (
    <div className="pe-photo-editor" role="dialog" aria-modal aria-label="사진 편집">
      <div className="pe-photo-head">
        <strong>SmartEditor</strong>
        <span className="pe-grow" />
        <button type="button" onClick={() => s.setPopup(null)}>취소</button>
        <button type="button" className="is-primary" onClick={() => { s.setPopup(null); if (changed) s.say("편집한 사진 저장은 아직 연결되지 않았어요 (button_action.md 3-2)"); }}>완료</button>
      </div>
      <div className="pe-photo-main">
        <div className="pe-photo-stage">{photo?.src ? <img src={photo.src} alt="편집할 사진" onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} /> : <ImageIcon size={icon.hero} aria-label="사진 없음" />}</div>
        <div className="pe-photo-panel"><b>{PHOTO_TOOLS[tool]}</b>{panel()}</div>
        <div className="pe-photo-tools" role="toolbar" aria-label="편집 도구">
          {PHOTO_TOOLS.map((t, i) => {
            const Icon = TOOL_ICONS[i];
            return <button key={t} type="button" aria-label={t} title={t} className={tool === i ? "is-selected" : ""} onClick={() => setTool(i)}><Icon size={icon.xl} aria-hidden /></button>;
          })}
          <span className="pe-grow" />
          <button type="button" aria-label="언어"><Languages size={icon.xl} aria-hidden /></button>
        </div>
      </div>
      <div className="pe-photo-list">
        <span className="pe-photo-thumb">{photo?.src && <img src={photo.src} alt="" />}</span>
        <span className="pe-grow" />
        <span className="pe-photo-count">이미지 1 / 1 편집</span>
        <button type="button" aria-label="실행 취소" disabled={!changed}><Undo2 size={icon.md} /></button>
        <button type="button" aria-label="다시 실행" disabled><Redo2 size={icon.md} /></button>
        <button type="button" aria-label="원본으로" disabled={!changed} onClick={() => setChanged(false)}><RotateCcw size={icon.md} /></button>
        <span className="pe-grow" />
        <button type="button" aria-label="일괄 설정" disabled><Settings size={icon.md} /></button>
        <button type="button" aria-label="저장" disabled={!changed}><Save size={icon.md} /></button>
      </div>
    </div>
  );
}
