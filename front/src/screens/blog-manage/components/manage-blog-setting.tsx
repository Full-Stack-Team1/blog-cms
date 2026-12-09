// 블로그 설정 (Tistory /manage/setting/blog, measured 2026-11-20): blog picture (+), 블로그 이름 · 닉네임 · 설명, 아이콘 and
// 파비콘 rows with [불러오기] [삭제]; 주소 설정 (기본 도메인, 사이트맵 주소, 포스트 주소 [숫자 ⌄] with an example);
// 개인 도메인 설정 [도메인 연결하기]; 기타 설정 (RSS, 표시 시간); 데이터 관리 >. Each box has [변경사항 저장].
// Saved on the server: 블로그 이름·닉네임·설명 (PATCH /api/blog) and 표시 시간 (PATCH /api/blog/settings { timezone }).
// The picture, 포스트 주소 and RSS have no server place yet and stay in this tab (button_action.md 8-13).
import { useEffect, useRef, useState } from "react";
import { ChevronRight, CircleHelp, Plus } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { BLOG_SETTING, POST_ADDRESS, RSS_COUNTS, RSS_OPEN } from "@/dummy/blog-manage";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { usesLocalAuth } from "@/utils/local-auth";
import { saveMyProfile } from "@/utils/server-data";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

const TIMEZONES = ["Asia/Seoul", "Asia/Tokyo", "UTC"] as const;
/** What the example post address ends with for each choice. */
const ADDRESS_EXAMPLE = { 숫자: "123", 문자: "글-제목" } as const;
const NOT_YET = "서버 연결 뒤에 되는 기능이에요 (button_action.md 8-13)";

export function ManageBlogSetting() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const [info, setInfo] = useState({ name: me.blogTitle, nick: me.name, desc: me.intro });
  const [pic, setPic] = useState<string | null>(null);
  const [v, setV] = useState({ ...BLOG_SETTING });
  const [dirty, setDirty] = useState({ info: false, address: false, etc: false });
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
  const saveInfo = () => {
    if (usesLocalAuth()) { clean("info"); return; }
    void saveMyProfile({ ...(info.name.trim() ? { title: info.name.trim() } : {}), nickname: info.nick.trim(), intro: info.desc.trim() }).then((err) => {
      b.say(err ?? "블로그 정보를 저장했어요.");
      if (!err) clean("info");
    });
  };
  const saveEtc = () => saveSettingsThen({ timezone: v.timezone }, () => clean("etc"), b.say);
  return (
    <section className="bm-page">
      <ManageHead title="블로그 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <button type="button" className="bm-blog-pic" aria-label="블로그 이미지 찾아보기" onClick={() => file.current?.click()} style={pic ? { backgroundImage: `url(${pic})` } : undefined}>
            {!pic && <span><Plus size={icon.xl} aria-hidden /></span>}
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPic(URL.createObjectURL(f)); mark("info"); } }} />
          <label className="bm-field">블로그 이름<input value={info.name} onChange={(e) => { setInfo({ ...info, name: e.target.value }); mark("info"); }} /></label>
          <label className="bm-field">블로그 닉네임<input value={info.nick} onChange={(e) => { setInfo({ ...info, nick: e.target.value }); mark("info"); }} /></label>
          <label className="bm-field">블로그 설명<textarea value={info.desc} onChange={(e) => { setInfo({ ...info, desc: e.target.value }); mark("info"); }} /></label>
        </div>
        <ul className="bm-file-rows">
          <li><i aria-hidden /><b>아이콘</b><small>최적 사이즈 32x32, 64x64 / 파일형식 JPG, PNG</small><button type="button" className="bm-box-button" onClick={() => b.say(NOT_YET)}>불러오기</button><button type="button" className="bm-box-button" disabled>삭제</button></li>
          <li><i aria-hidden /><b>파비콘</b><small>파일형식 ICO</small><button type="button" className="bm-box-button" onClick={() => b.say(NOT_YET)}>불러오기</button><button type="button" className="bm-box-button" disabled>삭제</button></li>
        </ul>
        <ManageSave dirty={dirty.info} onSave={saveInfo} />
      </div>

      <ManageHead title="주소 설정" />
      <div className="bm-box">
        <p className="bm-address"><b>기본 도메인</b><em>{home}</em><small>보안접속 중 <CircleHelp size={icon.xs} aria-hidden /></small></p>
        <p className="bm-address"><b>사이트맵 주소</b><em>{origin}/sitemap.xml</em><small>자동 생성 안내 <CircleHelp size={icon.xs} aria-hidden /></small></p>
        <div className="bm-form">
          <div className="bm-sentence">포스트 주소를 <ManageSelect label="포스트 주소" value={v.postAddress} options={POST_ADDRESS} onChange={(x) => { setV({ ...v, postAddress: x }); mark("address"); }} /> 로 설정합니다.</div>
          <p className="bm-example">{home}/<em>{ADDRESS_EXAMPLE[v.postAddress as keyof typeof ADDRESS_EXAMPLE]}</em></p>
        </div>
        <ManageSave local dirty={dirty.address} onSave={() => setDirty((d) => ({ ...d, address: false }))} />
      </div>

      <ManageHead title="개인 도메인 설정" />
      <div className="bm-box bm-box-note is-split">
        <p>가비아, 후이즈 등 도메인 등록 업체에서 구입한 도메인을 연결할 수 있습니다.</p>
        <button type="button" className="bm-box-button is-wide" onClick={() => b.say(NOT_YET)}>도메인 연결하기</button>
      </div>

      <ManageHead title="기타 설정" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">RSS는 <ManageSelect label="RSS 공개" value={v.rss} options={RSS_OPEN} onChange={(x) => { setV({ ...v, rss: x }); mark("etc"); }} /> 로 설정하며, 공개될 RSS를 <ManageSelect label="RSS 개수" value={v.rssCount} options={RSS_COUNTS} onChange={(x) => { setV({ ...v, rssCount: x }); mark("etc"); }} /> 개로 갱신합니다.</div>
          <div className="bm-sentence">표시 시간은 <ManageSelect wide label="표시 시간" value={v.timezone} options={TIMEZONES} onChange={(x) => { setV({ ...v, timezone: x }); mark("etc"); }} /> (을)를 기준으로 설정합니다.</div>
        </div>
        <ManageSave dirty={dirty.etc} onSave={saveEtc} />
      </div>

      <ManageHead title="데이터 관리" />
      <button type="button" className="bm-box bm-data" onClick={() => b.say("블로그 폐쇄·백업은 아직 만들지 않았어요 (button_action.md 8-13)")}>
        <span><b>데이터 관리하기</b><small>블로그를 폐쇄하거나 백업할 수 있습니다.</small></span><ChevronRight size={icon.xl} aria-hidden />
      </button>
    </section>
  );
}
