// Phone "등록" opens the publish sheet (Naver blog app capture): category >, topic >, 4 visibility options, writing settings >,
// save as default, edit tags, post as notice, [발행]. Writing settings and topic open as full pages.
// Real publishing: button_action.md 1-3.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { DEFAULT_OPTIONS, endTagOnEnter, NO_TOPIC, parseTags, PROTECTED_PASSWORD, type PostEditorState, type PublishOptions, type PublishStart } from "@/hooks/use-post-editor";
import { shownTopicColumns, useHomeLayout } from "@/utils/home-layout";
import { CategoryInput, DIRECT_INPUT } from "./category-input";
import { useEditorCategories } from "./publish-layer";
import { pickPublishAt, scheduleBounds, startScheduleInput } from "@/utils/schedule";

const VISIBILITY = [
  { value: "public", label: "전체", hint: "모든 사람이 이 글을 볼 수 있습니다." },
  { value: "neighbor", label: "이웃", hint: "내 이웃만 이 글을 볼 수 있습니다." },
  { value: "mutual", label: "서로이웃", hint: "서로이웃만 이 글을 볼 수 있습니다." },
  { value: "private", label: "비공개", hint: "나만 이 글을 볼 수 있습니다." },
  { value: "protected", label: "보호", hint: "비밀번호를 아는 사람만 본문을 볼 수 있습니다." },
] as const;
const OPTIONS = [
  { key: "comment", label: "댓글 허용" }, { key: "like", label: "공감 허용" }, { key: "search", label: "검색 허용" }, { key: "external", label: "외부 공유 허용" },
] as const;
const PAGE_TITLE = { main: "발행 옵션", settings: "글쓰기 설정", topic: "주제", category: "카테고리" } as const;
/** 외부 공유 sits in its own group under the other three. */
const EXTERNAL = OPTIONS.find((o) => o.key === "external")!;
const INNER_OPTIONS = OPTIONS.filter((o) => o !== EXTERNAL);
/** Same start and onKeep as the PC window (publish-layer.tsx). */
export function MobilePublishSheet({ s, start, onKeep }: { s: PostEditorState; start: PublishStart; onKeep?: (now: PublishStart) => void }) {
  const [page, setPage] = useState<"main" | "settings" | "topic" | "category">("main");
  const [topic, setTopic] = useState(start.topic ?? NO_TOPIC);
  // 운영자가 숨긴 주제는 고를 수 없다(#433).
  const topics = shownTopicColumns(useHomeLayout()).flat();
  const [visibility, setVisibility] = useState<string>(start.visibility);
  const [password, setPassword] = useState("");
  const [options, setOptions] = useState<PublishOptions>(start.options ?? DEFAULT_OPTIONS);
  const [keepDefault, setKeepDefault] = useState(false);
  const [notice, setNotice] = useState(Boolean(start.isNotice));
  const [tags, setTags] = useState(start.tags);
  // 발행 시간 (#428), as in the PC window.
  const [when, setWhen] = useState<"now" | "reserve">(start.publishAt ? "reserve" : "now");
  const [at, setAt] = useState(() => startScheduleInput(start.publishAt));
  const reserve = Boolean(start.schedulable) && when === "reserve";
  const categories = useEditorCategories(start.category);
  const [category, setCategory] = useState<string>(start.category ?? categories[0]);
  useEffect(() => { onKeep?.({ visibility, tags, category, options, topic }); }, [visibility, tags, category, options, topic, onKeep]);
  const [typing, setTyping] = useState(false); // 카테고리 직접입력
  const close = () => s.setPopup(null);
  const toggle = (label: string, on: boolean, change: (on: boolean) => void) => (
    <label className="pe-m-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" className="pe-m-switch" checked={on} onChange={(e) => change(e.target.checked)} />
    </label>
  );

  if (page !== "main") {
    return (
      <div className="pe-m-page" role="dialog" aria-label={PAGE_TITLE[page]}>
        <header className="pe-m-page-head">
          <button type="button" aria-label="뒤로" onClick={() => setPage("main")}><ChevronLeft size={icon.xxl} /></button>
          <strong>{PAGE_TITLE[page]}</strong>
        </header>
        {page === "category" ? (
          <div className="pe-m-rows">
            {typing
              ? <div className="pe-m-row is-block"><span>{DIRECT_INPUT}</span><CategoryInput onSaved={(name) => { setCategory(name); setTyping(false); setPage("main"); }} /></div>
              : <button type="button" className="pe-m-row" onClick={() => setTyping(true)}><span>{DIRECT_INPUT}</span><ChevronRight size={icon.md} aria-hidden /></button>}
            {categories.map((c) => (
              <label key={c} className="pe-m-row"><span>{c}</span><input type="radio" name="pe-m-category" checked={category === c} onChange={() => { setCategory(c); setPage("main"); }} /></label>
            ))}
          </div>
        ) : page === "settings" ? (
          <div className="pe-m-rows">
            {INNER_OPTIONS.map((o) => toggle(o.label, options[o.key], (on) => setOptions({ ...options, [o.key]: on })))}
            {toggle("블로그, 카페 공유(링크 허용)", options.share, (on) => setOptions({ ...options, share: on }))}
            {toggle(EXTERNAL.label, options.external, (on) => setOptions({ ...options, external: on }))}
          </div>
        ) : (
          <div className="pe-m-rows">
            {[NO_TOPIC, ...topics].map((t) => (
              <label key={t} className="pe-m-row"><span>{t}</span><input type="radio" name="pe-m-topic" checked={topic === t} onChange={() => { setTopic(t); setPage("main"); }} /></label>
            ))}
          </div>
        )}
      </div>
    );
  }
  const hint = VISIBILITY.find((v) => v.value === visibility)?.hint;
  const summary = OPTIONS.filter((o) => options[o.key]).map((o) => o.label).join(", ");
  return (
    <div className="pe-m-sheet-wrap" role="dialog" aria-modal aria-label="발행 옵션">
      <div className="pe-m-dim" onClick={close} />
      <div className="pe-m-sheet">
        <header className="pe-m-sheet-head">
          <strong>발행 옵션</strong>
          <button type="button" aria-label="닫기" onClick={close}><X size={icon.xxl} /></button>
        </header>
        <div className="pe-m-rows">
          <button type="button" className="pe-m-row" onClick={() => setPage("category")}><strong>카테고리</strong><span className="pe-m-value">{category} <ChevronRight size={icon.md} aria-hidden /></span></button>
          <button type="button" className="pe-m-row" onClick={() => setPage("topic")}>
            <span><strong>주제</strong> <small>선택하면 더 많은 곳에 추천됩니다.</small></span>
            <span className="pe-m-value">{topic} <ChevronRight size={icon.md} aria-hidden /></span>
          </button>
          <div className="pe-m-row is-block">
            <span><strong>공개 설정</strong> <small>{hint}</small></span>
            <div className="pe-m-segment" role="radiogroup" aria-label="공개 설정">
              {VISIBILITY.map((v) => (
                <button key={v.value} type="button" role="radio" aria-checked={visibility === v.value} className={visibility === v.value ? "is-selected" : ""} onClick={() => setVisibility(v.value)}>{v.label}</button>
              ))}
            </div>
            {visibility === "protected" && <input className="pe-line-input pe-publish-password" type="password" value={password} maxLength={PROTECTED_PASSWORD.max} autoComplete="new-password" placeholder={`비밀번호 ${PROTECTED_PASSWORD.min}~${PROTECTED_PASSWORD.max}자`} aria-label="보호 글 비밀번호" onChange={(e) => setPassword(e.target.value)} />}
          </div>
          <button type="button" className="pe-m-row" onClick={() => setPage("settings")}>
            <span className="pe-m-ellipsis"><strong>글쓰기 설정</strong> <small>{summary}</small></span>
            <ChevronRight size={icon.md} aria-hidden />
          </button>
          {toggle("이 설정을 기본값으로 저장", keepDefault, setKeepDefault)}
        </div>
        <div className="pe-m-rows is-second">
          <label className="pe-m-row">
            <strong>태그 편집</strong>
            <input className="pe-m-tag" value={tags} placeholder="#태그 입력" aria-label="태그" onChange={(e) => setTags(e.target.value)} onKeyDown={(e) => endTagOnEnter(e, setTags)} />
          </label>
          {start.schedulable && (
            <div className="pe-m-row is-block">
              <strong>발행 시간</strong>
              <div className="pe-m-segment is-two" role="radiogroup" aria-label="발행 시간">
                {(["now", "reserve"] as const).map((w) => (
                  <button key={w} type="button" role="radio" aria-checked={when === w} className={when === w ? "is-selected" : ""} onClick={() => setWhen(w)}>{w === "now" ? "현재" : "예약"}</button>
                ))}
              </div>
              {reserve && <input className="pe-line-input pe-publish-when" type="datetime-local" aria-label="예약 날짜와 시각" value={at} {...scheduleBounds()} onChange={(e) => setAt(e.target.value)} />}
            </div>
          )}
          {toggle("공지사항으로 등록", notice, setNotice)}
        </div>
        <button type="button" className="pe-m-publish" onClick={() => {
          const picked = pickPublishAt(reserve, at);
          if ("error" in picked) { s.say(picked.error); return; }
          s.publish({ category, topic, visibility, tags: parseTags(tags), options, password, publishAt: picked.publishAt, isNotice: notice, keepDefault });
        }}>{reserve ? "예약 발행" : "발행"}</button>
      </div>
    </div>
  );
}
