// The phone of each onboarding slide. Like the reference onboarding, the screens are drawn in code after this blog's
// real phone screens (글쓰기, 내 블로그 + 카테고리, 글 + 댓글 시트, 알림, 채팅) and play the real steps by themselves:
// typing, a finger press on the button that is used, sheets sliding up. When the steps end, the theme button is pressed
// and they play again from an empty screen in the other theme. The phones are pictures, not working screens:
// aria-hidden keeps them out of screen readers (the slide's title and text say the same thing).
import { useEffect, useState, type ReactNode } from "react";
import {
  AlignLeft, ArrowUp, Bell, Bookmark, Camera, ChevronDown, ChevronLeft, Ellipsis, EllipsisVertical, Heart, House,
  MapPin, Menu, MessageCircle, Minus, Moon, Plus, ScanSearch, Search, Send, Settings, SquarePlus, Sun, Type, X,
} from "lucide-react";
import { COMMENTS, ME, NOTICES, POSTS, USERS, CATEGORIES, COVER } from "@/dummy/blog";
import {
  CHAT_POST, CHAT_SCRIPT, CHAT_STEPS, EDITOR_STEPS, EDITOR_TEXT, ORGANIZE_CATEGORY, ORGANIZE_STEPS, SOCIAL_POST_ID,
  SOCIAL_STEPS, TYPE_MS, type DemoStep, type SlideId,
} from "../slides";

export type Tone = "light" | "dark";

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Plays `steps` in the light theme, then in the dark theme, then light again, and so on. With reduced motion it stays
 * on the last step in the light theme. `typed(id)` is the part of a typing step's text shown so far.
 */
export function useDemo(steps: readonly DemoStep[]) {
  const still = reducedMotion();
  const [tone, setTone] = useState<Tone>("light");
  const [at, setAt] = useState(still ? steps.length - 1 : 0);
  const [letters, setLetters] = useState(0);

  useEffect(() => {
    if (still) return;
    const step = steps[at];
    const typing = step.type !== undefined && letters < step.type.length;
    const timer = window.setTimeout(() => {
      if (typing) return setLetters((n) => n + 1);
      setLetters(0);
      if (at + 1 < steps.length) return setAt(at + 1);
      setAt(0);
      setTone((t) => (t === "light" ? "dark" : "light"));
    }, typing ? TYPE_MS : step.ms);
    return () => window.clearTimeout(timer);
  }, [still, steps, at, letters]);

  const index = (id: string) => steps.findIndex((s) => s.id === id);
  const step = steps[at].id;
  return {
    tone,
    step,
    /** True from step `id` on. */
    reached: (id: string) => at >= index(id),
    typed: (id: string) => {
      const i = index(id);
      const text = steps[i]?.type ?? "";
      return at > i || still ? text : at === i ? text.slice(0, letters) : "";
    },
    /** True while the finger presses the button of step `id`. */
    tap: (id: string) => step === id,
  };
}

/** A finger press on the element it is placed in (the element is position: relative). */
function Tap({ on }: { on: boolean }) {
  return on ? <span className="ob-tap" /> : null;
}

function Phone({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div className={`ob-phone ob-tone-${tone}`} aria-hidden data-tone={tone}>
      <div className="ob-screen">{children}</div>
    </div>
  );
}

function ThemeIcon({ tone }: { tone: Tone }) {
  return tone === "light" ? <Moon /> : <Sun />;
}

/** The blog's bottom tab bar on a phone: 홈, 검색, 글쓰기, 알림, 내 블로그. */
function TabBar({ bellTap = false }: { bellTap?: boolean }) {
  return (
    <nav className="ob-tabs">
      <House /><Search /><SquarePlus />
      <span className="ob-tab-bell"><Bell /><i className="ob-dot" /><Tap on={bellTap} /></span>
      <img loading="lazy" className="ob-tab-me" src={USERS[ME].avatar} alt="" />
    </nav>
  );
}

const day = (at: string) => `${at.slice(0, 10).replace(/-/g, ". ")}.`;

/* ---------- Slide 1: 글쓰기 ---------- */

function EditorDemo() {
  const d = useDemo(EDITOR_STEPS);
  const title = d.typed("title");
  const body = d.typed("body");
  const popup = d.reached("tapPlace") && !d.reached("placed");
  return (
    <Phone tone={d.tone}>
      <div className="ob-ed">
        <header className="ob-ed-top"><span>취소</span><strong>게시판 · 전체 <ChevronDown /></strong><strong>등록</strong></header>
        <div className="ob-ed-body">
          <p className={`ob-ed-title${title ? "" : " is-empty"}`}>{title || "제목"}{d.step === "title" && <i className="ob-caret" />}</p>
          <p className="ob-ed-place"><MapPin /> 위치 추가<Tap on={d.tap("tapPlace")} /></p>
          <p className={`ob-ed-text${body ? "" : " is-empty"}`}>{body || "나의 일상을 기록해보세요!"}{d.step === "body" && <i className="ob-caret" />}</p>
          {d.reached("placed") && (
            <div className="ob-ed-placecard ob-rise">
              <div className="ob-ed-map"><MapPin /></div>
              <div className="ob-ed-placetext"><strong>{EDITOR_TEXT.place}</strong><span>{EDITOR_TEXT.placeSub}</span></div>
            </div>
          )}
          {d.reached("photo") && <img loading="lazy" className="ob-ed-photo ob-rise" src={EDITOR_TEXT.photo} alt="" />}
        </div>
        <footer className="ob-ed-tools">
          <span className="ob-rel"><Camera /><Tap on={d.tap("tapPhoto")} /></span><Type /><AlignLeft /><Ellipsis />
          <span className="ob-ed-right"><span className="ob-rel"><ThemeIcon tone={d.tone} /><Tap on={d.tap("tapTheme")} /></span>저장<b>0</b></span>
        </footer>
        {popup && (
          <div className="ob-dim">
            <div className="ob-popup ob-rise">
              <div className="ob-popup-search"><span>국내 <ChevronDown /></span><Search /><span className={d.typed("placeQuery") ? "" : "is-empty"}>{d.typed("placeQuery") || "장소를 검색하세요."}{d.step === "placeQuery" && <i className="ob-caret" />}</span></div>
              <div className="ob-popup-map"><MapPin /><span className="ob-popup-zoom"><Plus /><Minus /></span></div>
              <div className="ob-popup-foot"><span>지도에 직접 표시</span><b className="ob-rel">확인<Tap on={d.tap("tapConfirm")} /></b></div>
            </div>
          </div>
        )}
      </div>
    </Phone>
  );
}

/* ---------- Slide 2: 카테고리 ---------- */

const MY_POSTS = POSTS.filter((p) => p.userId === ME);

function OrganizeDemo() {
  const d = useDemo(ORGANIZE_STEPS);
  const filtered = d.reached("filtered");
  const sheet = d.reached("sheet") && !filtered;
  const posts = filtered ? MY_POSTS.filter((p) => p.category === ORGANIZE_CATEGORY) : MY_POSTS;
  const count = (c: string) => MY_POSTS.filter((p) => p.category === c).length;
  return (
    <Phone tone={d.tone}>
      <div className="ob-blog">
        <div className="ob-cover" style={{ backgroundImage: `url(${COVER})` }}>
          <div className="ob-cover-top"><ChevronLeft /><span className="ob-cover-tools"><span className="ob-rel"><ThemeIcon tone={d.tone} /><Tap on={d.tap("tapTheme")} /></span><ScanSearch /><Menu /></span></div>
          <p className="ob-cover-stat">오늘 28 · 전체 382</p>
          <p className="ob-cover-title">{USERS[ME].blogTitle}</p>
          <div className="ob-cover-me"><img loading="lazy" src={USERS[ME].avatar} alt="" /><span><b>{USERS[ME].name}</b><small>2명의 이웃</small></span></div>
        </div>
        <div className="ob-blog-bar">
          <b className="ob-rel">{filtered ? ORGANIZE_CATEGORY : "전체글"} <ChevronDown /><Tap on={d.tap("tapAll")} /></b>
        </div>
        <ul className="ob-list" key={filtered ? "one" : "all"}>
          {posts.map((p) => (
            <li key={p.id} className="ob-rise">
              <span><small>{p.category}</small><b>{p.title}</b><small>{day(p.at)}</small></span>
              {p.photos[0] && <img loading="lazy" src={p.photos[0]} alt="" />}
            </li>
          ))}
        </ul>
        <TabBar />
        {sheet && (
          <div className="ob-full ob-rise">
            <header className="ob-full-top"><X /><b>카테고리</b><Settings /></header>
            <ul className="ob-cats">
              <li className="is-on"><b>전체글</b><b>{MY_POSTS.length}</b></li>
              {CATEGORIES[ME].map((c) => (
                <li key={c} className="ob-rel"><span>{c}</span><span>{count(c)}</span>{c === ORGANIZE_CATEGORY && <Tap on={d.tap("tapCategory")} />}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Phone>
  );
}

/* ---------- Slide 3: 댓글 · 알림 ---------- */

const SOCIAL_POST = POSTS.find((p) => p.id === SOCIAL_POST_ID)!;
const SOCIAL_COMMENTS = COMMENTS.filter((c) => c.postId === SOCIAL_POST_ID);

function SocialDemo() {
  const d = useDemo(SOCIAL_STEPS);
  const author = USERS[SOCIAL_POST.userId];
  const sheetUp = d.reached("sheet") && !d.reached("tapBell");
  const sheetDown = d.step === "dragSheet";
  const notice = d.reached("notice");
  return (
    <Phone tone={d.tone}>
      <div className="ob-post">
        <header className="ob-post-top"><ChevronLeft /><b className={notice ? "ob-center" : undefined}>{notice ? "알림" : author.blogTitle}</b><span className="ob-rel"><ThemeIcon tone={d.tone} /><Tap on={d.tap("tapTheme")} /></span></header>
        {notice ? (
          <ul className="ob-notice ob-rise">
            {NOTICES.map((n) => {
              const post = POSTS.find((p) => p.id === n.postId);
              const what = n.kind === "comment" ? "님이 댓글을 남겼어요." : n.kind === "like" ? "님이 글에 공감했어요." : "님이 나를 이웃으로 추가했어요.";
              return (
                <li key={n.id} className={n.read ? "" : "is-new"}>
                  <img loading="lazy" src={USERS[n.userId].avatar} alt="" />
                  <span><b>{USERS[n.userId].name}</b><span>{what}</span><small>{post ? `${post.title} · ` : ""}{day(n.at)}</small></span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="ob-post-view"><div className={`ob-post-scroll${d.reached("scroll") ? " is-down" : ""}`}>
            <div className="ob-post-head"><small>{SOCIAL_POST.category}</small><b>{SOCIAL_POST.title}</b><small>{author.name} · 2026. 11. 20. 07:30</small></div>
            <p>{SOCIAL_POST.body[0]}</p>
            <img loading="lazy" className="ob-post-photo" src={SOCIAL_POST.photos[0]} alt="" />
            <p>{SOCIAL_POST.body[1]}</p>
            <p>{SOCIAL_POST.body[2]}</p>
            <div className="ob-post-actions">
              <Heart /><span className="ob-like"><Heart /> {SOCIAL_POST.likes}</span>
              <span className="ob-rel"><MessageCircle /> {SOCIAL_COMMENTS.length}<Tap on={d.tap("tapComment")} /></span>
              <span><Send /> {SOCIAL_POST.shares}</span>
              <span className="ob-post-end"><Bookmark /><Ellipsis /></span>
            </div>
          </div></div>
        )}
        <TabBar bellTap={d.tap("tapBell")} />
        {sheetUp && (
          <div className="ob-dim is-bottom">
            <div className={`ob-sheet${sheetDown ? " is-leaving" : ""}`}>
              <span className="ob-sheet-handle ob-rel"><Tap on={sheetDown} /></span>
              <header className="ob-sheet-top"><b>댓글 {SOCIAL_COMMENTS.length}</b><span className="ob-chip">글보기</span></header>
              {SOCIAL_COMMENTS.map((c) => (
                <div key={c.id} className="ob-comment">
                  <img loading="lazy" src={USERS[c.userId].avatar} alt="" />
                  <div>
                    <p className="ob-comment-name"><b>{USERS[c.userId].name}</b><EllipsisVertical /></p>
                    <p>{c.text}</p>
                    <small>2026. 11. 20. 08:10</small>
                    <p className="ob-comment-actions"><span className="ob-chip">답글</span><span className="ob-chip"><Heart /> {c.likes}</span></p>
                  </div>
                </div>
              ))}
              <p className="ob-sheet-first"><ArrowUp /> 첫 댓글로 이동</p>
              <div className="ob-sheet-input"><span>댓글을 입력해주세요.</span><b>등록</b></div>
            </div>
          </div>
        )}
      </div>
    </Phone>
  );
}

/* ---------- Slide 4: 채팅 ---------- */

function ChatDemo() {
  const d = useDemo(CHAT_STEPS);
  const shown = CHAT_SCRIPT.filter((_, i) => d.reached(`msg${i}`)).length;
  const typing = CHAT_SCRIPT.findIndex((_, i) => d.step === `typing${i}`);
  const typingFrom = typing >= 0 ? CHAT_SCRIPT[typing].from : null;
  return (
    <Phone tone={d.tone}>
      <div className="ob-chat-screen">
        <header className="ob-post-top"><ChevronLeft /><b>{CHAT_POST.author} · 1:1 채팅</b><span className="ob-rel"><ThemeIcon tone={d.tone} /><Tap on={d.tap("tapTheme")} /></span></header>
        <div className="ob-chat-post">
          <img loading="lazy" src={CHAT_POST.cover} alt="" />
          <div><p className="ob-chat-post-title">{CHAT_POST.title}</p><p className="ob-chat-post-by">{CHAT_POST.author}의 글에서 대화 중</p></div>
        </div>
        <ol className="ob-chat" data-testid="ob-chat">
          {CHAT_SCRIPT.slice(0, shown).map((line, i) => (
            <li key={i} className={`ob-msg ob-msg-${line.from}`}>
              {line.from === "author" && <img loading="lazy" className="ob-msg-avatar" src={CHAT_POST.avatar} alt="" />}
              {line.photo ? <img loading="lazy" className="ob-msg-photo" src={line.photo} alt={line.photoAlt} /> : <span className="ob-bubble">{line.text}</span>}
            </li>
          ))}
          {typingFrom && (
            <li className={`ob-msg ob-msg-${typingFrom}`}>
              {typingFrom === "author" && <img loading="lazy" className="ob-msg-avatar" src={CHAT_POST.avatar} alt="" />}
              <span className="ob-bubble ob-typing"><i /><i /><i /></span>
            </li>
          )}
        </ol>
        <div className="ob-chat-input">메시지 입력</div>
      </div>
    </Phone>
  );
}

const DEMOS: Record<SlideId, () => ReactNode> = { editor: EditorDemo, organize: OrganizeDemo, social: SocialDemo, chat: ChatDemo };

export function SlideDemo({ id }: { id: SlideId }) {
  const Demo = DEMOS[id];
  return <Demo />;
}
