// Photo editor "SmartEditor": covers the screen, top bar (cancel, done), 10 tools down the right,
// a panel per tool, and the image strip at the bottom (undo, redo, original, apply to all, save).
// 크기 · 자르기 · 필터(흑백) · 보정(밝기) really change the picture: [완료] draws it on a canvas and, on the server, saves it as a
// new photo with editedFrom = the original (POST /api/media/images, #347); the block then shows the new photo.
import { useState } from "react";
import {
  Brush, Crop, Frame, Grid2x2, Image as ImageIcon, Languages, Paperclip, PenTool, Redo2, RotateCcw, Save, Scaling, Settings, SlidersHorizontal, Smile, Type, Undo2,
} from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { CROP_RATIOS, FRAMES, PHOTO_TOOLS, RESIZE_PRESETS } from "@/utils/post-editor-config";
import { editFilter, isEdited, NO_EDIT, renderEdit, type PhotoEdit } from "@/utils/photo-edit";
import { usesLocalAuth } from "@/utils/local-auth";
import { uploadEditedPhoto } from "@/utils/server-data";

const MEDIA = "/api/media/";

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
  const [edit, setEdit] = useState<PhotoEdit>(NO_EDIT);
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<PhotoEdit>) => { setEdit((e) => ({ ...e, ...patch })); setChanged(true); };
  const photo = s.current?.type === "image" ? s.current : s.blocks.find((b) => b.type === "image");
  const choose = (list: readonly string[], selected = 0) => (
    <div className="pe-photo-options">
      {list.map((t, i) => <button key={t} type="button" className={i === selected ? "is-selected" : ""} onClick={() => setChanged(true)}>{t}</button>)}
    </div>
  );
  const panel = () => {
    switch (PHOTO_TOOLS[tool]) {
      case "크기": return (
        <>
          <button type="button" className={`pe-photo-wide${edit.width === null ? " is-selected" : ""}`} onClick={() => change({ width: null })}>{size ? `원본 ${size.w} x ${size.h}` : "원본"}</button>
          <div className="pe-photo-options">{RESIZE_PRESETS.map((w) => <button key={w} type="button" className={edit.width === Number(w) ? "is-selected" : ""} onClick={() => change({ width: Number(w) })}>{w}</button>)}</div>
        </>
      );
      case "자르기": return (
        <>
          <div className="pe-photo-options">{CROP_RATIOS.map((r, i) => <button key={r} type="button" className={edit.ratio === r || (i === FREE_CROP && edit.ratio === "자유") ? "is-selected" : ""} onClick={() => change({ ratio: r })}>{r}</button>)}</div>
          <div className="pe-photo-actions"><button type="button" onClick={() => change({ ratio: "원본" })}>재설정</button></div>
        </>
      );
      case "필터": return <><label className="pe-photo-range">흑백 {edit.gray}%<input type="range" min={0} max={100} value={edit.gray} aria-label="흑백 필터 강도" onChange={(e) => change({ gray: Number(e.target.value) })} /></label></>;
      case "보정": return <><label className="pe-photo-range">밝기 {edit.brightness}%<input type="range" min={50} max={150} value={edit.brightness} aria-label="밝기" onChange={(e) => change({ brightness: Number(e.target.value) })} /></label><button type="button" onClick={() => change({ brightness: 100, gray: 0 })}>재설정</button></>;
      case "액자": return choose(FRAMES);
      case "서명": return choose(SIGNS, NO_SIGN);
      case "모자이크": return <>{choose(["사각", "원"])}<input type="range" aria-label="모자이크 세기" /></>;
      case "텍스트": return <div className="pe-photo-grid">{Array.from({ length: TEXT_STYLE_COUNT }, (_, i) => <button key={i} type="button" aria-label={`글자 꾸밈 ${i + 1}`} />)}</div>;
      case "스티커": return choose(STICKER_TABS);
      default: return <p className="pe-panel-empty">클립 기능은 아직 연결되지 않았어요.</p>;
    }
  };
  // [완료]: nothing that changes the picture was chosen → just close. Otherwise draw it and save it as a new photo.
  const done = async () => {
    if (!photo?.src || !isEdited(edit)) { s.setPopup(null); return; }
    setSaving(true);
    try {
      const file = await renderEdit(photo.src, edit, photo.sub || "photo.jpg");
      if (usesLocalAuth() || !photo.src.startsWith(MEDIA)) {
        s.update(photo.id, { src: URL.createObjectURL(file) });
      } else {
        const r = await uploadEditedPhoto(file, photo.src.slice(MEDIA.length));
        if ("error" in r) { s.say(r.error); return; }
        s.update(photo.id, { src: `${MEDIA}${r.id}` });
      }
      s.say("편집한 사진을 저장했어요.");
      s.setPopup(null);
    } catch {
      s.say("사진을 그리지 못했어요. 다른 사진으로 해 주세요.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="pe-photo-editor" role="dialog" aria-modal aria-label="사진 편집">
      <div className="pe-photo-head">
        <strong>SmartEditor</strong>
        <span className="pe-grow" />
        <button type="button" onClick={() => s.setPopup(null)}>취소</button>
        <button type="button" className="is-primary" disabled={saving} onClick={() => void done()}>{saving ? "저장 중…" : "완료"}</button>
      </div>
      <div className="pe-photo-main">
        <div className="pe-photo-stage">{photo?.src ? <img src={photo.src} alt="편집할 사진" style={{ filter: editFilter(edit) }} onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} /> : <ImageIcon size={icon.hero} aria-label="사진 없음" />}</div>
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
