// Publish settings: 562 wide, right under the publish button. Category, topic, visibility, options, tags, time, notice, [발행].
// "주제 선택 안 함 >" turns the same window into the 4-column topic list. Real publishing: button_action.md 1-3.
import { useEffect, useState } from "react";
import { ChevronDown, CircleHelp, ChevronUp } from "lucide-react";
import { icon } from "@/ui/theme";
import { DEFAULT_OPTIONS, endTagOnEnter, NO_CATEGORY, NO_TOPIC, parseTags, PROTECTED_PASSWORD, TAG_MAX, type PostEditorState, type PublishOptions, type PublishStart } from "@/hooks/use-post-editor";
import { shownTopicColumns, useHomeLayout } from "@/utils/home-layout";
import { loadSharedCategories, myCategoryTree, sharedCategories, useServerData } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { EDITOR_CATEGORIES } from "@/dummy/post-editor";
import { CategoryInput, DIRECT_INPUT } from "./category-input";
import { pickPublishAt, scheduleBounds, startScheduleInput } from "@/utils/schedule";

const VISIBILITY = [
  { value: "public", label: "전체공개", hint: "모든 사람이 이 글을 볼 수 있습니다." },
  { value: "neighbor", label: "이웃공개", hint: "내 이웃만 이 글을 볼 수 있습니다." },
  { value: "mutual", label: "서로이웃공개", hint: "서로이웃만 이 글을 볼 수 있습니다." },
  { value: "private", label: "비공개", hint: "이 글을 나만 볼 수 있습니다." },
  { value: "protected", label: "보호", hint: "비밀번호를 아는 사람만 본문을 볼 수 있습니다." },
] as const;
const OPTIONS = [
  { key: "comment", label: "댓글허용" }, { key: "like", label: "공감허용" }, { key: "search", label: "검색허용", help: "검색 허용 도움말" },
  { key: "share", label: "블로그/카페 공유(링크 허용)", help: "끄면 글 화면에서 주소 복사가 막혀요." }, { key: "external", label: "외부 공유 허용", help: "끄면 글 화면에서 휴대폰 공유하기가 막혀요." },
] as const;
/** start: where the window opens; onKeep hears every change so closing and reopening keeps the choices (button_action.md 1-3). */
export function PublishLayer({ s, start, onKeep }: { s: PostEditorState; start: PublishStart; onKeep?: (now: PublishStart) => void }) {
  const [screen, setScreen] = useState<"main" | "topic">("main");
  // 운영자가 숨긴 주제는 고를 수 없다(#433).
  const topicColumns = shownTopicColumns(useHomeLayout());
  const categories = useEditorCategories(start.category);
  const [category, setCategory] = useState<string>(start.category ?? categories[0]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  // 직접입력 (팀장 2026-12-16): the name box between 카테고리 and 주제.
  const [typing, setTyping] = useState(false);
  const [topic, setTopic] = useState(start.topic ?? NO_TOPIC);
  const [picked, setPicked] = useState(topic);
  const [visibility, setVisibility] = useState<string>(start.visibility);
  const [password, setPassword] = useState("");
  const [folded, setFolded] = useState(false);
  const [options, setOptions] = useState<PublishOptions>(start.options ?? DEFAULT_OPTIONS);
  const [tags, setTags] = useState(start.tags);
  // 공지사항으로 등록 · 이 설정을 기본값으로 유지 (A20·A22): 발행 요청의 isNotice·keepDefault.
  const [notice, setNotice] = useState(Boolean(start.isNotice));
  const [keepDefault, setKeepDefault] = useState(false);
  // 발행 시간 (#428): [예약] shows the date·time box; a scheduled draft opens on its own time.
  const [when, setWhen] = useState<"now" | "reserve">(start.publishAt ? "reserve" : "now");
  const [at, setAt] = useState(() => startScheduleInput(start.publishAt));
  const reserve = Boolean(start.schedulable) && when === "reserve";
  useEffect(() => { onKeep?.({ visibility, tags, category, options, topic }); }, [visibility, tags, category, options, topic, onKeep]);
  if (screen === "topic") {
    return (
      <div className="pe-publish-layer is-topic" role="dialog" aria-label="주제 설정">
        <strong className="pe-publish-heading">주제 설정</strong>
        <p className="pe-publish-guide">주제를 선택하면 내블로그와 블로그 홈에서 주제별로 글을 볼 수 있습니다.<br />주제를 선택하지 않아도 ‘블로그 홈 &gt; 주제별 글보기 &gt; 전체’에서 볼 수 있습니다.</p>
        <div className="pe-topic-grid">
          {topicColumns.map((col, c) => (
            <ul key={c}>
              {c === 0 && <li className="pe-topic-head">엔터테인먼트·예술</li>}
              {col.map((t) => <li key={t}><label className="pe-radio"><input type="radio" name="pe-topic" checked={picked === t} onChange={() => setPicked(t)} /> {t}</label></li>)}
            </ul>
          ))}
        </div>
        <label className="pe-radio pe-topic-none"><input type="radio" name="pe-topic" checked={picked === "주제 선택 안 함"} onChange={() => setPicked("주제 선택 안 함")} /> 주제 선택 안 함</label>
        <div className="pe-publish-actions">
          <button type="button" className="pe-popup-button" onClick={() => setScreen("main")}>취소</button>
          <button type="button" className="pe-popup-button is-primary" onClick={() => { setTopic(picked); setScreen("main"); }}>확인</button>
        </div>
      </div>
    );
  }
  const hint = VISIBILITY.find((v) => v.value === visibility)?.hint;
  return (
    <div className="pe-publish-layer" role="dialog" aria-label="발행 설정">
      <div className="pe-publish-row">
        <span className="pe-publish-label">카테고리</span>
        <div className="pe-select-box">
          <button type="button" className="pe-select-button" aria-expanded={categoryOpen} onClick={() => setCategoryOpen(!categoryOpen)}>{category}<ChevronDown size={icon.xs} aria-hidden /></button>
          {categoryOpen && (
            <ul className="pe-menu-list" role="listbox">
              <li><button type="button" role="option" aria-selected={typing} onClick={() => { setTyping(true); setCategoryOpen(false); }}>{DIRECT_INPUT}</button></li>
              {categories.map((c) => <li key={c}><button type="button" role="option" aria-selected={category === c} onClick={() => { setCategory(c); setTyping(false); setCategoryOpen(false); }}>{c}</button></li>)}
            </ul>
          )}
        </div>
      </div>
      {typing && (
        <div className="pe-publish-row">
          <span className="pe-publish-label">{DIRECT_INPUT}</span>
          <CategoryInput onSaved={(name) => { setCategory(name); setTyping(false); s.say(`‘${name}’ 카테고리를 저장하고 골랐어요.`); }} />
        </div>
      )}
      <div className="pe-publish-row">
        <span className="pe-publish-label">주제</span>
        <button type="button" className="pe-link-button" onClick={() => { setPicked(topic); setScreen("topic"); }}>{topic} &gt;</button>
      </div>
      <div className="pe-publish-row">
        <span className="pe-publish-label">공개 설정</span>
        <div>
          <div className="pe-radio-row">
            {VISIBILITY.map((v) => <label key={v.value} className="pe-radio"><input type="radio" name="pe-visibility" checked={visibility === v.value} onChange={() => setVisibility(v.value)} /> {v.label}</label>)}
          </div>
          <p className="pe-publish-hint">{hint}</p>
          {visibility === "protected" && <input className="pe-line-input pe-publish-password" type="password" value={password} maxLength={PROTECTED_PASSWORD.max} autoComplete="new-password" placeholder={`비밀번호 ${PROTECTED_PASSWORD.min}~${PROTECTED_PASSWORD.max}자 (고칠 때 비우면 그대로)`} aria-label="보호 글 비밀번호" onChange={(e) => setPassword(e.target.value)} />}
        </div>
      </div>
      <div className="pe-publish-row">
        <span className="pe-publish-label">발행 설정</span>
        {!folded && (
          <div className="pe-check-grid">
            {OPTIONS.map((o) => (
              <span key={o.key} className="pe-check-item">
                <label className="pe-check"><input type="checkbox" checked={options[o.key]} onChange={(e) => setOptions({ ...options, [o.key]: e.target.checked })} /> {o.label}</label>
                {"help" in o && <button type="button" className="pe-tip-button" aria-label={o.help}><CircleHelp size={icon.sm} /></button>}
              </span>
            ))}
          </div>
        )}
        <button type="button" className="pe-fold" aria-label={folded ? "발행 설정 열기" : "발행 설정 닫기"} onClick={() => setFolded(!folded)}>
          {folded ? <ChevronDown size={icon.md} /> : <ChevronUp size={icon.md} />}
        </button>
      </div>
      <label className="pe-check pe-keep-default"><input type="checkbox" checked={keepDefault} onChange={(e) => setKeepDefault(e.target.checked)} /> 이 설정을 기본값으로 유지</label>
      <div className="pe-publish-row">
        <span className="pe-publish-label">태그 편집</span>
        <input className="pe-tag-input" value={tags} placeholder={`태그 입력 (최대 ${TAG_MAX}개)`} aria-label="태그" onChange={(e) => setTags(e.target.value)} onKeyDown={(e) => endTagOnEnter(e, setTags)} />
      </div>
      {start.schedulable && (
        <div className="pe-publish-row">
          <span className="pe-publish-label">발행 시간</span>
          <div>
            <div className="pe-radio-row">
              <label className="pe-radio"><input type="radio" name="pe-when" checked={when === "now"} onChange={() => setWhen("now")} /> 현재</label>
              <label className="pe-radio"><input type="radio" name="pe-when" checked={when === "reserve"} onChange={() => setWhen("reserve")} /> 예약</label>
            </div>
            {reserve && <input className="pe-line-input pe-publish-when" type="datetime-local" aria-label="예약 날짜와 시각" value={at} {...scheduleBounds()} onChange={(e) => setAt(e.target.value)} />}
          </div>
        </div>
      )}
      <div className="pe-publish-bottom">
        <label className="pe-check"><input type="checkbox" checked={notice} onChange={(e) => setNotice(e.target.checked)} /> 공지사항으로 등록</label>
        <button type="button" className="pe-publish-confirm" onClick={() => {
          const picked = pickPublishAt(reserve, at);
          if ("error" in picked) { s.say(picked.error); return; }
          s.publish({ category, topic, visibility, tags: parseTags(tags), options, password, publishAt: picked.publishAt, isNotice: notice, keepDefault });
        }}>{reserve ? "예약 발행" : "발행"}</button>
      </div>
    </div>
  );
}

/** editorCategories, kept current: the shared names are read when the window opens. */
export function useEditorCategories(startCategory: string | null): readonly string[] {
  useServerData();
  useEffect(() => { void loadSharedCategories(); }, []);
  return editorCategories(startCategory);
}

/**
 * My categories from the server (GET /api/categories); the stand-in list in vite dev, then 카테고리 없음 (sent as
 * categoryId null). A post being edited keeps its own choice in the list too, even before my list has loaded.
 */
export function editorCategories(startCategory: string | null): readonly string[] {
  const mine: readonly string[] = usesLocalAuth() ? EDITOR_CATEGORIES : myCategoryTree().tree.flatMap((c) => [c.name, ...(c.children ?? []).map((l) => l.name)]);
  // 함께 쓰는 카테고리: the other members' names after 카테고리 없음, so a new post still starts on my own first one.
  const has = new Set([...mine, NO_CATEGORY].map((c) => c.toLowerCase()));
  const all = [...mine, NO_CATEGORY, ...sharedCategories().filter((c) => !has.has(c.toLowerCase()))];
  return startCategory === null || all.includes(startCategory) ? all : [...all, startCategory];
}
