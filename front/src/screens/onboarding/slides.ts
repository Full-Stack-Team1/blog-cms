// Onboarding slides shown once right after sign-up (/onboarding): what the blog lets you do, in four pages.
// Each slide has one phone that plays the real steps on this blog's screens (drawn in code, like the reference
// onboarding): first in the light theme, then the theme button is pressed and the same steps play again from an empty
// screen in the dark theme, and so on. The steps of every slide are listed here; the screens are in components/demos.tsx.

export type SlideId = "editor" | "organize" | "social" | "chat";

export interface OnboardingSlide {
  id: SlideId;
  title: string;
  description: string;
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    id: "editor",
    title: "사진·지도까지, 쓰고 싶은 대로",
    description: "제목과 내용을 쓰고, 위치 추가로 지도를, 사진 버튼으로 사진을 넣어요.",
  },
  {
    id: "organize",
    title: "카테고리로 글을 정리해요",
    description: "내 블로그에서 '전체글'을 누르고 카테고리를 고르면 그 글만 모아 봐요.",
  },
  {
    id: "social",
    title: "댓글·알림으로 이야기를 나눠요",
    description: "글 아래 말풍선을 누르면 댓글이 열리고, 아래 종을 누르면 새 소식을 알림으로 봐요.",
  },
  {
    id: "chat",
    title: "궁금하면 작성자에게 바로 채팅으로",
    description: "글을 읽다가 작성자에게 1:1 실시간 채팅으로 물어보고, 사진도 주고받아요.",
  },
];

export const ONBOARDING_LABELS = { skip: "건너뛰기", previous: "이전", next: "다음", start: "시작하기", toDark: "어두운 화면으로 보기", toLight: "밝은 화면으로 보기" } as const;

/**
 * One step of a slide's demo. `ms` is how long the step stays. A step with `type` first types that text one letter
 * at a time (TYPE_MS each) and then stays `ms`. A step whose id starts with "tap" shows a finger press on its button.
 */
export type DemoStep = { id: string; ms: number; type?: string };

/** Time per typed letter (ms). */
export const TYPE_MS = 90;
const TAP_MS = 750;

/** Slide 1, 글쓰기 (/blog/write on a phone): title, body, 위치 추가 → 장소 검색 → 확인, 사진, then the theme button. */
export const EDITOR_TEXT = {
  title: "제주 2박 3일 여행기",
  body: "성산일출봉에서 해 뜨는 걸 보고, 바다를 따라 천천히 걸었다.",
  place: "성산일출봉",
  placeSub: "제주 서귀포시 성산읍 성산리",
  photo: "/onboarding/jeju-seongsan-coast.jpg",
} as const;
export const EDITOR_STEPS: readonly DemoStep[] = [
  { id: "start", ms: 700 },
  { id: "title", ms: 300, type: EDITOR_TEXT.title },
  { id: "body", ms: 500, type: EDITOR_TEXT.body },
  { id: "tapPlace", ms: TAP_MS },
  { id: "placeQuery", ms: 400, type: EDITOR_TEXT.place },
  { id: "tapConfirm", ms: TAP_MS },
  { id: "placed", ms: 1000 },
  { id: "tapPhoto", ms: TAP_MS },
  { id: "photo", ms: 1400 },
  { id: "tapTheme", ms: TAP_MS },
];

/** Slide 2, 내 블로그 (/blog/me): 전체글 ▾ → 카테고리 → 여행, and only the 여행 posts stay. */
export const ORGANIZE_CATEGORY = "여행";
export const ORGANIZE_STEPS: readonly DemoStep[] = [
  { id: "start", ms: 1000 },
  { id: "tapAll", ms: TAP_MS },
  { id: "sheet", ms: 1000 },
  { id: "tapCategory", ms: TAP_MS },
  { id: "filtered", ms: 2000 },
  { id: "tapTheme", ms: TAP_MS },
];

/** Slide 3, 글 (/blog/p/s1): scroll down, 💬 opens the comment sheet, swipe it down, then 🔔 opens 알림. */
export const SOCIAL_POST_ID = "s1";
export const SOCIAL_STEPS: readonly DemoStep[] = [
  { id: "start", ms: 1000 },
  { id: "scroll", ms: 1200 },
  { id: "tapComment", ms: TAP_MS },
  { id: "sheet", ms: 2000 },
  { id: "dragSheet", ms: 800 },
  { id: "tapBell", ms: TAP_MS },
  { id: "notice", ms: 2000 },
  { id: "tapTheme", ms: TAP_MS },
];

/** Slide 4: a reader asks the author of a Jeju post about it, and the chat plays out one message at a time. */
export type ChatLine = { from: "reader" | "author"; text?: string; photo?: string; photoAlt?: string };
export const CHAT_POST = { title: "제주 2박 3일, 성산일출봉부터 바다까지", author: "하나의 여행", avatar: "/dummy/avatar-hana.svg", cover: "/onboarding/jeju-seongsan-ilchulbong.jpg" } as const;
export const CHAT_SCRIPT: readonly ChatLine[] = [
  { from: "reader", text: "헐 여기 갔다왔어?" },
  { from: "author", text: "웅 ㅋㅋㅋ 어제 갔다왔어~" },
  { from: "reader", text: "와 완전부럽다!!" },
  { from: "author", photo: "/onboarding/jeju-seongsan-coast.jpg", photoAlt: "작성자가 보낸 성산 해안 사진" },
];
/** "typing" dots, then the message, for each line (ms). */
export const CHAT_STEPS: readonly DemoStep[] = [
  { id: "start", ms: 800 },
  ...CHAT_SCRIPT.flatMap((_, i) => [{ id: `typing${i}`, ms: 700 }, { id: `msg${i}`, ms: 700 }]),
  { id: "end", ms: 1200 },
  { id: "tapTheme", ms: TAP_MS },
];
