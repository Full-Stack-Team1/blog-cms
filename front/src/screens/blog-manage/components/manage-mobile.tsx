// 모바일 (Tistory /manage/design/mobile, measured 2026-11-20): "모바일웹 자동 연결을 [사용합니다. ⌄]" + note,
// a phone-sized preview of the blog, [변경사항 저장].
import { useState } from "react";
import { useBlogCtx } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { ME, POSTS } from "@/dummy/blog";
import { useUser } from "@/contexts/blog-context";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

const USE = ["사용합니다.", "사용하지 않습니다."] as const;

export function ManageMobile() {
  const me = useUser(ME);
  const [use, setUse] = useState<string>(USE[0]);
  const [dirty, setDirty] = useState(false);
  const { b } = useBlogCtx();
  useBlogSettings((s) => setUse(s.mobile.autoLink));
  const save = () => saveSettingsThen({ mobile: { autoLink: use } }, () => setDirty(false), b.say);
  const popular = POSTS.filter((p) => p.userId === ME && p.visibility === "public").sort((a, b) => b.reads - a.reads).slice(0, 3);
  return (
    <section className="bm-page">
      <ManageHead title="모바일웹 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">모바일웹 자동 연결을 <ManageSelect label="모바일웹 자동 연결" value={use} options={USE} onChange={(v) => { setUse(v); setDirty(true); }} /></div>
          <small>사용 시 모바일에서 접속 시 자동으로 모바일웹으로 전환되며, 사용하지 않아도 직접 모바일 주소로 접속할 경우 모바일웹으로 접속됩니다.</small>
        </div>
        <div className="bm-phone-preview" aria-label="모바일웹 미리보기">
          <div className="bm-phone-cover"><b>{me.blogTitle}</b><small>{me.intro}</small></div>
          <p className="bm-phone-title">인기글</p>
          <ul>{popular.map((p) => <li key={p.id}><span>{p.title}</span>{p.photos[0] && <img src={p.photos[0]} alt="" loading="lazy" />}</li>)}</ul>
        </div>
        <ManageSave dirty={dirty} onSave={save} />
      </div>
    </section>
  );
}
