// 블로그 설정 (Tistory /manage/setting/blog, measured 2026-11-20): blog picture (+), 블로그 이름 · 닉네임 · 설명, 아이콘 and
// 파비콘 rows with [불러오기] [삭제]; 주소 설정 (기본 도메인, 사이트맵 주소); 기타 설정 (표시 시간). Each box has [변경사항 저장].
// 개인 도메인 설정 · 데이터 관리(폐쇄·백업) · 포스트 주소(숫자·문자) · RSS는 뺐다(2026-12-11 팀장 결정: 과제 명세의 필수·선택
// 어디에도 없음. 글 주소는 명세 필수인 슬러그 주소 하나).
// Saved on the server: 블로그 이름·닉네임·설명 and the blog picture (PATCH /api/blog, the picture uploaded first), 아이콘 ·
// 파비콘 right away on [불러오기] / [삭제] (PATCH /api/blog { icon | favicon }, #395), 표시 시간 (PATCH /api/blog/settings).
import { useEffect, useRef, useState } from "react";
import { CircleHelp, Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { BLOG_SETTING } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { usesLocalAuth } from "@/utils/local-auth";
import { saveMyProfile, uploadProfilePhotos } from "@/utils/server-data";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

const TIMEZONES = ["Asia/Seoul", "Asia/Tokyo", "UTC"] as const;
const LOCAL = "이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-13)";
/** The 아이콘 · 파비콘 rows: what each saves and says. */
const FILE_ROWS = [
  { key: "icon", name: "아이콘", hint: "최적 사이즈 32x32, 64x64 / 파일형식 JPG, PNG" },
  { key: "favicon", name: "파비콘", hint: "최적 사이즈 32x32 / 파일형식 JPG, PNG" },
] as const;

export function ManageBlogSetting() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const [info, setInfo] = useState({ name: me.blogTitle, nick: me.name, desc: me.intro });
  const [pic, setPic] = useState<File | null>(null);
  const [picUrl, setPicUrl] = useState<string | null>(me.image ?? null);
  const [busy, setBusy] = useState(false);
  const rowFile = useRef<HTMLInputElement>(null);
  const [rowKey, setRowKey] = useState<"icon" | "favicon">("icon");
  const [v, setV] = useState({ ...BLOG_SETTING });
  const [dirty, setDirty] = useState({ info: false, etc: false });
  const file = useRef<HTMLInputElement>(null);
  // The address is only known in the browser; reading it after the first render keeps server and client HTML the same.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const home = `${origin}${blogHref.blog(ME)}`;
  const mark = (g: keyof typeof dirty) => setDirty((d) => ({ ...d, [g]: true }));
  const clean = (g: keyof typeof dirty) => setDirty((d) => ({ ...d, [g]: false }));
  useBlogSettings((s) => setV((x) => ({ ...x, timezone: s.timezone })));
  // The saved profile arrives after the first render; show it unless the user already started typing.
  useEffect(() => {
    if (!dirty.info) setInfo({ name: me.blogTitle, nick: me.name, desc: me.intro });
    // only when the saved profile changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.blogTitle, me.name, me.intro]);
  useEffect(() => { if (!pic) setPicUrl(me.image ?? null); }, [me.image, pic]);
  const saveInfo = async () => {
    if (usesLocalAuth()) { clean("info"); return; }
    const photos = await uploadProfilePhotos(pic ? { image: pic } : {});
    const err = typeof photos === "string" ? photos
      : await saveMyProfile({ ...(info.name.trim() ? { title: info.name.trim() } : {}), nickname: info.nick.trim(), intro: info.desc.trim(), ...photos });
    b.say(err ?? "블로그 정보를 저장했어요.");
    if (!err) { clean("info"); setPic(null); }
  };
  /** [불러오기] uploads and saves at once; [삭제] saves null. */
  const saveRow = async (key: "icon" | "favicon", file: File | null) => {
    const name = key === "icon" ? "아이콘" : "파비콘";
    if (usesLocalAuth()) { b.say(LOCAL); return; }
    setBusy(true);
    const photos = file ? await uploadProfilePhotos({ [key]: file }) : { [key]: null };
    const err = typeof photos === "string" ? photos : await saveMyProfile(photos);
    setBusy(false);
    b.say(err ?? (file ? `${name}을 저장했어요.` : `${name}을 지웠어요.`));
  };
  const saveEtc = () => saveSettingsThen({ timezone: v.timezone }, () => clean("etc"), b.say);
  return (
    <section className="bm-page">
      <ManageHead title="블로그 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <button type="button" className="bm-blog-pic" aria-label="블로그 이미지 찾아보기" onClick={() => file.current?.click()} style={picUrl ? { backgroundImage: `url(${picUrl})` } : undefined}>
            {!picUrl && <span><Plus size={icon.xl} aria-hidden /></span>}
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPic(f); setPicUrl(URL.createObjectURL(f)); mark("info"); } e.target.value = ""; }} />
          <label className="bm-field">블로그 이름<input value={info.name} onChange={(e) => { setInfo({ ...info, name: e.target.value }); mark("info"); }} /></label>
          <label className="bm-field">블로그 닉네임<input value={info.nick} onChange={(e) => { setInfo({ ...info, nick: e.target.value }); mark("info"); }} /></label>
          <label className="bm-field">블로그 설명<textarea value={info.desc} onChange={(e) => { setInfo({ ...info, desc: e.target.value }); mark("info"); }} /></label>
        </div>
        <ul className="bm-file-rows">
          {FILE_ROWS.map((r) => (
            <li key={r.key}>
              <i aria-hidden style={me[r.key] ? { backgroundImage: `url(${me[r.key]})` } : undefined} /><b>{r.name}</b><small>{r.hint}</small>
              <button type="button" className="bm-box-button" disabled={busy} onClick={() => { setRowKey(r.key); rowFile.current?.click(); }}>불러오기</button>
              <button type="button" className="bm-box-button" disabled={busy || !me[r.key]} onClick={() => void saveRow(r.key, null)}>삭제</button>
            </li>
          ))}
        </ul>
        <input ref={rowFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void saveRow(rowKey, f); }} />
        <ManageSave dirty={dirty.info} onSave={() => void saveInfo()} />
      </div>

      <ManageHead title="주소 설정" />
      <div className="bm-box">
        <p className="bm-address"><b>기본 도메인</b><em>{home}</em><small>보안접속 중 <CircleHelp size={icon.xs} aria-hidden /></small></p>
        <p className="bm-address"><b>사이트맵 주소</b><em>{origin}/sitemap.xml</em><small>자동 생성 안내 <CircleHelp size={icon.xs} aria-hidden /></small></p>
      </div>

      <ManageHead title="기타 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">표시 시간은 <ManageSelect wide label="표시 시간" value={v.timezone} options={TIMEZONES} onChange={(x) => { setV({ ...v, timezone: x }); mark("etc"); }} /> (을)를 기준으로 설정합니다.</div>
        </div>
        <ManageSave dirty={dirty.etc} onSave={saveEtc} />
      </div>
    </section>
  );
}
