// 홈편집 (photo mine 4·5·6): 취소 · 홈편집 · 적용, cover (image, blog name, nickname),
// intro, popular/featured posts, list tab & view type. 글감 and 클립 were removed by the user. Saving: button_action.md 8-6.
// 커버 스타일 · 주소 검색 · 영역 추가 · 순서 바꾸기는 뺐다(2026-12-11 팀장 결정: 과제 명세의 필수·선택 어디에도 없음).
// [적용] saves 블로그 이름 · 별명 · 소개 글 and the picked cover · profile pictures (uploaded first, #395) with PATCH /api/blog,
// the same as 블로그 설정, and goes back to the blog. The same request saves 전화번호 (with the 개인정보 consent when it
// changes) and its public switch, the shown sections and the 기본 뷰 (#390, #410); they are read back from GET /api/blog.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, ChevronRight, Minus, Phone, Plus, Check } from "lucide-react";
import { icon } from "@/ui/theme";
import { COVER, ME, POSTS } from "@/dummy/blog";
import type { ListView } from "@/hooks/use-blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { useGoBack } from "@/hooks/use-go-back";
import { Segmented } from "@/ui/components/segmented";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadMyBlog, loadProfile, saveMyProfile, signedIn, uploadProfilePhotos, type HomeEditPatch } from "@/utils/server-data";
import { saveBlogSettings } from "@/utils/blog-settings";

const VIEW_LABEL: Record<ListView, string> = { grid: "그리드형", list: "목록형", card: "카드형" };
/** How many posts the 인기글 tab lists. */
const POPULAR_MAX = 5;
/** 대표글 at most (the server says the same, blog-settings-schema FEATURED_MAX). */
const FEATURED_MAX = 3;

export function HomeEdit() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const [title, setTitle] = useState(me.blogTitle);
  const [nick, setNick] = useState(me.name);
  const [intro, setIntro] = useState(me.intro);
  const [saving, setSaving] = useState(false);
  const [typed, setTyped] = useState(false);
  const [cover, setCover] = useState(me.cover ?? COVER);
  const [avatar, setAvatar] = useState(me.avatar);
  /** Pictures picked in this tab, uploaded on [적용]. */
  const [picked, setPicked] = useState<{ cover?: File; image?: File }>({});
  const [show, setShow] = useState(me.sections ?? { intro: true, popular: true });
  const [view, setView] = useState<ListView>(me.defaultView ?? b.view);
  /** 전화번호 as typed, the saved one (to know whether it changed), its public switch and the consent for a new number. */
  const [phone, setPhone] = useState("");
  const [savedPhone, setSavedPhone] = useState("");
  const [phonePublic, setPhonePublic] = useState(false);
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void loadMyBlog().then((d) => {
      if (!live || !d) return;
      setPhone(d.phone ?? ""); setSavedPhone(d.phone ?? ""); setPhonePublic(d.phonePublic);
      setShow({ intro: d.sections?.find((x) => x.key === "intro")?.visible ?? true, popular: d.sections?.find((x) => x.key === "popular")?.visible ?? true });
      if (d.defaultView) setView(d.defaultView);
    });
    return () => { live = false; };
  }, []);
  const phoneText = phone.trim();
  const phoneChanged = phoneText !== savedPhone;
  const [tab, setTab] = useState<"popular" | "pick">("popular");
  // 대표글 (유저 시나리오 B 홈편집 문제 1): up to FEATURED_MAX of my public posts, saved with PATCH /api/blog/settings { featured }.
  const [featured, setFeatured] = useState<string[]>(me.featured ?? []);
  const [featuredTouched, setFeaturedTouched] = useState(false);
  useEffect(() => { if (!featuredTouched) setFeatured(me.featured ?? []); }, [me.featured, featuredTouched]);
  const toggleFeatured = (id: string) => {
    setFeaturedTouched(true);
    setFeatured((list) => list.includes(id) ? list.filter((x) => x !== id) : list.length >= FEATURED_MAX ? (b.say(`대표글은 ${FEATURED_MAX}개까지 고를 수 있어요.`), list) : [...list, id]);
  };
  const [viewOpen, setViewOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const avatarPicker = useRef<HTMLInputElement>(null);
  const mine = POSTS.filter((p) => p.userId === ME && p.visibility === "public");
  const popular = [...mine].sort((a, c) => c.likes - a.likes).slice(0, POPULAR_MAX);
  const leave = useGoBack(blogHref.blog(ME));
  // The saved profile arrives after the first render; show it unless the user already started typing.
  useEffect(() => {
    if (!typed) { setTitle(me.blogTitle); setNick(me.name); setIntro(me.intro); }
    // only when the saved profile changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.blogTitle, me.name, me.intro]);
  useEffect(() => { if (!picked.cover) setCover(me.cover ?? COVER); }, [me.cover, picked.cover]);
  useEffect(() => { if (!picked.image) setAvatar(me.avatar); }, [me.avatar, picked.image]);
  const pick = (key: "cover" | "image", show: (url: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    show(URL.createObjectURL(f));
    setPicked((p) => ({ ...p, [key]: f }));
  };
  const type = <T,>(set: (v: T) => void) => (v: T) => { set(v); setTyped(true); };
  const apply = async () => {
    if (!title.trim()) { b.say("블로그 이름을 입력해 주세요."); return; }
    if (!nick.trim()) { b.say("별명을 입력해 주세요."); return; }
    if (phoneChanged && phoneText && !consent) { b.say("전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요."); return; }
    if (usesLocalAuth()) { b.setView(view); b.say("홈을 저장했어요."); leave(); return; }
    // A new number goes with its consent; an emptied box deletes the number (and its public flag) with phone: null.
    const more: HomeEditPatch = {
      sections: [{ key: "intro", visible: show.intro }, { key: "popular", visible: show.popular }],
      defaultView: view,
      ...(phoneChanged ? { phone: phoneText || null, ...(phoneText ? { phoneConsent: true } : {}) } : {}),
      ...(phoneText ? { phonePublic } : {}),
    };
    setSaving(true);
    const photos = await uploadProfilePhotos(picked);
    let err = typeof photos === "string" ? photos : await saveMyProfile({ title: title.trim(), nickname: nick.trim(), intro: intro.trim(), ...photos, ...more });
    if (!err && featuredTouched) {
      err = await saveBlogSettings({ featured: featured.filter((id) => mine.some((p) => p.id === id)) });
      const id = signedIn()?.id;
      if (!err && id) await loadProfile(id);
    }
    setSaving(false);
    b.say(err ?? "홈을 저장했어요.");
    if (!err) { b.setView(view); leave(); }
  };
  const section = (key: keyof typeof show, name: string, hint: string) => (
    <div className="bl-edit-section-head">
      <span><b>{name}</b><small>{hint}</small></span>
      <button type="button" className="bl-outline" aria-pressed={!show[key]} onClick={() => setShow({ ...show, [key]: !show[key] })}>
        {show[key] ? <><Minus size={icon.md} aria-hidden /> 숨기기</> : <><Plus size={icon.md} aria-hidden /> 보이기</>}
      </button>
    </div>
  );

  return (
    <div className="bl-edit">
      <header className="bl-edit-top">
        <button type="button" onClick={leave}>취소</button>
        <h1>홈편집</h1>
        <button type="button" disabled={saving} onClick={() => void apply()}>{saving ? "저장 중…" : "적용"}</button>
      </header>
      <section className="bl-edit-cover" style={{ backgroundImage: `url(${cover})` }}>
        <div className="bl-edit-cover-buttons">
          <button type="button" onClick={() => picker.current?.click()}><Camera size={icon.lg} aria-hidden /> 이미지 변경</button>
        </div>
        <input ref={picker} type="file" accept="image/*" hidden onChange={pick("cover", setCover)} />
        <textarea className="bl-edit-title" rows={2} value={title} aria-label="블로그 이름" onChange={(e) => type(setTitle)(e.target.value)} />
        <div className="bl-edit-profile">
          <span className="bl-edit-avatar">
            <img loading="eager" className="bl-avatar is-cover" src={avatar} alt="" />
            <button type="button" aria-label="프로필 사진 변경" onClick={() => avatarPicker.current?.click()}><Camera size={icon.sm} aria-hidden /></button>
            <input ref={avatarPicker} type="file" accept="image/*" hidden onChange={pick("image", setAvatar)} />
          </span>
          <input value={nick} placeholder="별명을 입력하세요." aria-label="별명" onChange={(e) => type(setNick)(e.target.value)} />
        </div>
      </section>

      {section("intro", "소개", "소개 글, 전화번호를 보여줍니다.")}
      {show.intro && (
        <div className="bl-edit-fields">
          <input placeholder="내 블로그를 소개해 보세요." aria-label="소개 글" value={intro} onChange={(e) => type(setIntro)(e.target.value)} />
          <label className="bl-edit-field"><Phone size={icon.lg} aria-hidden /><input placeholder="전화번호를 입력하세요." aria-label="전화번호" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <p className="bl-edit-note">개인정보 수집 및 이용 안내 <ChevronRight size={icon.sm} aria-hidden /></p>
          <p className="bl-edit-note">전화번호는 블로그 소개에 보여 주기 위해 받으며, 번호를 지우면 함께 지워집니다.</p>
          {phoneChanged && phoneText && (
            <label className="bl-edit-check-row"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> 개인정보 수집 및 이용에 동의합니다.</label>
          )}
          <label className="bl-edit-check-row"><input type="checkbox" checked={phonePublic && !!phoneText} disabled={!phoneText} onChange={(e) => setPhonePublic(e.target.checked)} /> 전화번호를 블로그에 공개</label>
        </div>
      )}

      {section("popular", "인기글/대표글", "주간 인기글과 대표글을 보여줍니다.")}
      {show.popular && (
        <div className="bl-edit-popular">
          <Segmented tabs className="bl-edit-tabs" value={tab} onChange={setTab} options={[
            ["popular", <><i className="bl-step">1</i> 인기글</>],
            ["pick", <><Plus size={icon.lg} aria-hidden /> 대표글</>],
          ]} />
          <h2>{tab === "popular" ? "인기글" : "대표글"}</h2>
          {tab === "popular" && (popular.length
            ? <ol className="bl-edit-list">{popular.map((p) => <li key={p.id}>{p.title}<small>♡ {p.likes}</small></li>)}</ol>
            : <p className="bl-empty">인기글 목록이 없습니다.</p>)}
          {tab === "pick" && (mine.length === 0 ? <p className="bl-empty">공개한 글이 없어 대표글을 고를 수 없어요.</p> : (
            <>
              <p className="bl-edit-hint">블로그 홈에 보여 줄 글을 {FEATURED_MAX}개까지 골라 주세요. ({featured.length}/{FEATURED_MAX})</p>
              <ul className="bl-edit-list is-pick">{mine.map((p) => (
                <li key={p.id}><label><input type="checkbox" checked={featured.includes(p.id)} onChange={() => toggleFeatured(p.id)} /> {p.title}</label></li>
              ))}</ul>
            </>
          ))}
        </div>
      )}

      <div className="bl-edit-section-head"><span><b>목록 탭 &amp; 뷰 타입</b><small>선택한 목록 탭과 뷰 타입을 기본으로 보여줍니다.</small></span></div>
      <div className="bl-edit-view">
        <button type="button" aria-expanded={viewOpen} onClick={() => setViewOpen(!viewOpen)}>
          <Check className="bl-edit-check" size={icon.lg} aria-hidden /> 블로그 <span>{VIEW_LABEL[view]}</span><ChevronRight size={icon.lg} aria-hidden />
        </button>
        {viewOpen && (
          <ul role="radiogroup" aria-label="기본 뷰 타입">
            {(Object.keys(VIEW_LABEL) as ListView[]).map((v) => (
              <li key={v}><button type="button" role="radio" aria-checked={view === v} onClick={() => { setView(v); setViewOpen(false); }}>{VIEW_LABEL[v]}</button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
