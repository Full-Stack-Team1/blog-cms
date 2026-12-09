// 콘텐츠 설정 (Tistory /manage/setting/contents, measured 2026-11-20): default post state (공개 · 보호 · 비공개),
// paragraph spacing (사용합니다 · 사용하지 않습니다), CCL (표시합니다 · 표시하지 않습니다), [변경사항 저장].
import { useState } from "react";
import { CONTENT_SETTING } from "@/dummy/blog-manage";
import { useBlogCtx } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

const STATES = ["공개", "보호", "비공개"] as const;
const USE = ["사용합니다", "사용하지 않습니다"] as const;
const SHOW = ["표시합니다", "표시하지 않습니다"] as const;

export function ManageSettingContents() {
  const [v, setV] = useState({ ...CONTENT_SETTING });
  const [dirty, setDirty] = useState(false);
  const { b } = useBlogCtx();
  useBlogSettings((s) => setV(s.contents));
  const save = () => saveSettingsThen({ contents: v }, () => setDirty(false), b.say);
  const set = (k: keyof typeof v, value: string) => { setV((s) => ({ ...s, [k]: value })); setDirty(true); };
  return (
    <section className="bm-page">
      <ManageHead title="콘텐츠 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">글쓰기 시 기본으로 저장할 글 상태는 <ManageSelect label="기본 글 상태" value={v.defaultState} options={STATES} onChange={(x) => set("defaultState", x)} /> 로 설정합니다.</div>
          <div className="bm-sentence">단락 앞뒤에 공백을 <ManageSelect label="단락 앞뒤 공백" value={v.paragraphSpace} options={USE} onChange={(x) => set("paragraphSpace", x)} /></div>
        </div>
        <div className="bm-form is-line">
          <div className="bm-sentence">저작물 사용 허가(CCL)를 <ManageSelect label="저작물 사용 허가" value={v.ccl} options={SHOW} onChange={(x) => set("ccl", x)} /></div>
        </div>
        <ManageSave dirty={dirty} onSave={save} />
      </div>
    </section>
  );
}
