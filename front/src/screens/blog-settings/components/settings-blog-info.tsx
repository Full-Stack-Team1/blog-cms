// 블로그 정보 (Naver blog admin, capture 2026-11-21): 블로그 주소, 블로그명 (25자), 별명 (10자), 소개글 (200자) with their help text.
// Naver-only rows (네이버ID 타입, 연령그룹) are left out; 블로그 프로필 이미지 is ours (below the capture).
import { useEffect, useRef, useState } from "react";
import { ME } from "@/dummy/blog";
import { BLOG_INFO_MAX } from "@/dummy/blog-settings";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { saveMyProfile, uploadProfilePhotos } from "@/utils/server-data";
import { SettingsHead } from "./settings-head";
import { SettingsRow } from "./settings-row";
import { SettingsSave } from "./settings-save";

export function SettingsBlogInfo() {
  const me = useUser(ME);
  const [v, setV] = useState({ name: me.blogTitle, nick: me.name, intro: me.intro });
  const [pic, setPic] = useState(me.avatar);
  /** The picture picked here, uploaded on 저장 (#395). */
  const [picked, setPicked] = useState<File | null>(null);
  const [dirty, setDirty] = useState(false);
  const [origin, setOrigin] = useState("");
  // The address is only known in the browser; reading it after the first render keeps server and client HTML the same.
  useEffect(() => setOrigin(window.location.origin), []);
  const file = useRef<HTMLInputElement>(null);
  const { b } = useBlogCtx();
  // The saved profile arrives after the first render; show it unless the user already started typing.
  useEffect(() => {
    if (!dirty) setV({ name: me.blogTitle, nick: me.name, intro: me.intro });
    // only when the saved profile changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.blogTitle, me.name, me.intro]);
  useEffect(() => { if (!picked) setPic(me.avatar); }, [me.avatar, picked]);
  // 저장: 블로그명·별명·소개글과 고른 프로필 이미지 (올린 뒤 image, PATCH /api/blog, #395).
  const save = async () => {
    if (usesLocalAuth()) { setDirty(false); return; }
    const photos = await uploadProfilePhotos(picked ? { image: picked } : {});
    const err = typeof photos === "string" ? photos
      : await saveMyProfile({ ...(v.name.trim() ? { title: v.name.trim() } : {}), nickname: v.nick.trim(), intro: v.intro.trim(), ...photos });
    b.say(err ?? "블로그 정보를 저장했어요.");
    if (!err) { setDirty(false); setPicked(null); }
  };
  const set = (k: keyof typeof v, value: string) => { setV((s) => ({ ...s, [k]: value })); setDirty(true); };
  return (
    <section className="bs-page">
      <SettingsHead title="블로그 정보" />
      <SettingsRow label="블로그 주소"><span className="bs-text">{origin}{blogHref.blog(ME)}</span></SettingsRow>
      <SettingsRow label="블로그명" help={`한글, 영문, 숫자 혼용가능 (한글 기준 ${BLOG_INFO_MAX.name}자 이내)`}>
        <input className="bs-input" aria-label="블로그명" maxLength={BLOG_INFO_MAX.name} value={v.name} onChange={(e) => set("name", e.target.value)} />
      </SettingsRow>
      <SettingsRow label="별명" help={`한글, 영문, 숫자 혼용가능 (한글 기준 ${BLOG_INFO_MAX.nick}자 이내)`}>
        <input className="bs-input" aria-label="별명" maxLength={BLOG_INFO_MAX.nick} value={v.nick} onChange={(e) => set("nick", e.target.value)} />
      </SettingsRow>
      <SettingsRow label="소개글" help={<>블로그 프로필 영역의<br />프로필 이미지 아래에 반영됩니다.<br />(한글 기준 {BLOG_INFO_MAX.intro}자 이내)</>}>
        <textarea className="bs-input is-tall" aria-label="소개글" maxLength={BLOG_INFO_MAX.intro} value={v.intro} onChange={(e) => set("intro", e.target.value)} />
      </SettingsRow>
      <SettingsRow label="블로그 프로필 이미지" help="블로그 프로필 영역에 보이는 사진입니다.">
        <span className="bs-pic">
          <img loading="eager" src={pic} alt="" />
          <button type="button" className="bs-button" onClick={() => file.current?.click()}>등록</button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPic(URL.createObjectURL(f)); setPicked(f); setDirty(true); } e.target.value = ""; }} />
        </span>
      </SettingsRow>
      <SettingsSave dirty={dirty} onSave={() => void save()} />
    </section>
  );
}
