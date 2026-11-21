// 홈편집 (photo mine 4·5·6): 취소 · 홈편집 · 적용, cover (image, cover style, blog name, nickname),
// intro, popular/featured posts, list tab & view type. 글감 and 클립 were removed by the user. Saving: button_action.md 8-6.
import { useRef, useState } from "react";
import { Camera, ChevronRight, MapPin, Minus, Phone, Plus, PanelTop, ArrowUpDown, Check } from "lucide-react";
import { icon } from "@/ui/theme";
import { COVER, ME, POSTS } from "@/dummy/blog";
import type { ListView } from "@/hooks/use-blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { Segmented } from "@/ui/components/segmented";

const VIEW_LABEL: Record<ListView, string> = { grid: "그리드형", list: "목록형", card: "카드형" };
/** How many posts the 인기글 tab lists. */
const POPULAR_MAX = 5;

export function HomeEdit() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const [title, setTitle] = useState(me.blogTitle);
  const [nick, setNick] = useState("");
  const [cover, setCover] = useState(COVER);
  const [show, setShow] = useState({ intro: true, popular: true });
  const [tab, setTab] = useState<"popular" | "pick">("popular");
  const [viewOpen, setViewOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const popular = POSTS.filter((p) => p.userId === ME && p.visibility === "public").sort((a, c) => c.likes - a.likes).slice(0, POPULAR_MAX);
  const leave = () => (history.length > 1 ? history.back() : location.assign(blogHref.blog(ME)));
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
        <button type="button" onClick={() => { b.say("적용은 아직 서버에 연결되지 않았어요 (button_action.md 8-6)"); }}>적용</button>
      </header>
      <section className="bl-edit-cover" style={{ backgroundImage: `url(${cover})` }}>
        <div className="bl-edit-cover-buttons">
          <button type="button" onClick={() => picker.current?.click()}><Camera size={icon.lg} aria-hidden /> 이미지 변경</button>
          <button type="button" onClick={() => b.say("커버 스타일은 아직 연결되지 않았어요 (button_action.md 8-6)")}><PanelTop size={icon.lg} aria-hidden /> 커버 스타일</button>
        </div>
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setCover(URL.createObjectURL(f)); e.target.value = ""; }} />
        <textarea className="bl-edit-title" rows={2} value={title} aria-label="블로그 이름" onChange={(e) => setTitle(e.target.value)} />
        <div className="bl-edit-profile">
          <span className="bl-edit-avatar">
            <img className="bl-avatar is-cover" src={me.avatar} alt="" />
            <button type="button" aria-label="프로필 사진 변경" onClick={() => b.say("프로필 사진 변경은 아직 연결되지 않았어요 (button_action.md 8-6)")}><Camera size={icon.sm} aria-hidden /></button>
          </span>
          <input value={nick} placeholder="별명을 입력하세요." aria-label="별명" onChange={(e) => setNick(e.target.value)} />
        </div>
      </section>

      {section("intro", "소개", "소개 글, 전화번호, 주소를 보여줍니다.")}
      {show.intro && (
        <div className="bl-edit-fields">
          <input placeholder="내 블로그를 소개해 보세요." aria-label="소개 글" defaultValue={me.intro} />
          <label className="bl-edit-field"><Phone size={icon.lg} aria-hidden /><input placeholder="전화번호를 입력하세요." aria-label="전화번호" inputMode="tel" /></label>
          <button type="button" className="bl-edit-field" onClick={() => b.say("주소 검색은 아직 연결되지 않았어요 (button_action.md 8-6)")}>
            <MapPin size={icon.lg} aria-hidden /><span>주소를 입력하세요.</span><ChevronRight size={icon.lg} aria-hidden />
          </button>
          <p className="bl-edit-note">개인정보 수집 및 이용 안내 <ChevronRight size={icon.sm} aria-hidden /></p>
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
          {tab === "popular" && popular.length
            ? <ol className="bl-edit-list">{popular.map((p) => <li key={p.id}>{p.title}<small>♡ {p.likes}</small></li>)}</ol>
            : <p className="bl-empty">{tab === "popular" ? "인기글 목록이 없습니다." : "대표글을 골라 주세요."}</p>}
        </div>
      )}

      <div className="bl-edit-section-head"><span><b>목록 탭 &amp; 뷰 타입</b><small>선택한 목록 탭과 뷰 타입을 기본으로 보여줍니다.</small></span></div>
      <div className="bl-edit-view">
        <button type="button" aria-expanded={viewOpen} onClick={() => setViewOpen(!viewOpen)}>
          <Check className="bl-edit-check" size={icon.lg} aria-hidden /> 블로그 <span>{VIEW_LABEL[b.view]}</span><ChevronRight size={icon.lg} aria-hidden />
        </button>
        {viewOpen && (
          <ul role="radiogroup" aria-label="기본 뷰 타입">
            {(Object.keys(VIEW_LABEL) as ListView[]).map((v) => (
              <li key={v}><button type="button" role="radio" aria-checked={b.view === v} onClick={() => { b.setView(v); setViewOpen(false); }}>{VIEW_LABEL[v]}</button></li>
            ))}
          </ul>
        )}
      </div>

      <nav className="bl-edit-bottom" aria-label="홈편집 도구">
        <button type="button" aria-label="영역 추가" onClick={() => b.say("영역 추가는 아직 연결되지 않았어요 (button_action.md 8-6)")}><Plus size={icon.xxl} aria-hidden /></button>
        <button type="button" aria-label="영역 순서 바꾸기" onClick={() => b.say("순서 바꾸기는 아직 연결되지 않았어요 (button_action.md 8-6)")}><ArrowUpDown size={icon.xxl} aria-hidden /></button>
      </nav>
    </div>
  );
}
