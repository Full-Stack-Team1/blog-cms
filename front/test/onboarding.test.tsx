// @vitest-environment jsdom
// 온보딩(/onboarding): 4장 슬라이드, 이전·다음·건너뛰기, 4번 실시간 채팅 장면, 그리고 이용약관·개인정보 처리방침 화면.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render as draw, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import OnboardingScreen from "../src/screens/onboarding";
import {
  CHAT_SCRIPT, CHAT_STEPS, EDITOR_STEPS, EDITOR_TEXT, ONBOARDING_SLIDES, ORGANIZE_CATEGORY, ORGANIZE_STEPS, SOCIAL_STEPS, TYPE_MS,
  type DemoStep,
} from "../src/screens/onboarding/slides";
import { ME, NOTICES, POSTS } from "../src/dummy/blog";
import { PrivacyScreen, TermsScreen } from "../src/screens/legal";
import { PRIVACY, TERMS } from "../src/screens/legal/content";
import { render } from "./render";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Where() {
  const at = useLocation();
  return <p data-testid="at">{at.pathname}</p>;
}
function drawOnboarding(path = "/onboarding?next=%2Fblog%2Fwrite") {
  draw(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/onboarding" element={<OnboardingScreen />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}
const title = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("온보딩 슬라이드", () => {
  it("글쓰기 → 정리 → 소통 → 실시간 채팅 4장을 이전·다음으로 넘기고, 마지막 [시작하기]는 ?next=로 간다", () => {
    drawOnboarding();
    expect(ONBOARDING_SLIDES.map((s) => s.id)).toEqual(["editor", "organize", "social", "chat"]);
    expect(title()).toBe(ONBOARDING_SLIDES[0].title);
    expect((screen.getByRole("button", { name: "이전" }) as HTMLButtonElement).disabled).toBe(true);
    for (let i = 1; i < ONBOARDING_SLIDES.length; i++) {
      fireEvent.click(screen.getByRole("button", { name: "다음" }));
      expect(title()).toBe(ONBOARDING_SLIDES[i].title);
    }
    fireEvent.click(screen.getByRole("button", { name: "이전" }));
    expect(title()).toBe(ONBOARDING_SLIDES[2].title);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: "시작하기" }));
    expect(screen.getByTestId("at").textContent).toBe("/blog/write");
  });

  it("건너뛰기는 언제든 ?next=로 가고, 다른 사이트 주소면 블로그 첫 화면으로 간다", () => {
    drawOnboarding("/onboarding?next=https%3A%2F%2Fevil.example");
    fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }));
    expect(screen.getByTestId("at").textContent).toBe("/blog");
  });

  it("달·해 버튼으로 온보딩 화면 전체를 어둡게·밝게 바꾼다", () => {
    drawOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "어두운 화면으로 보기" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "밝은 화면으로 보기" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});

// The demos run on timers: move time forward in small pieces so every step's effect schedules the next one.
const phone = () => document.querySelector(".ob-phone") as HTMLElement;
const inPhone = () => within(phone());
const stepTime = (s: DemoStep) => (s.type?.length ?? 0) * TYPE_MS + s.ms;
/** Time from the start of a run until step `id` begins. */
const until = (steps: readonly DemoStep[], id: string) => steps.slice(0, steps.findIndex((s) => s.id === id)).reduce((n, s) => n + stepTime(s), 0);
const loop = (steps: readonly DemoStep[]) => steps.reduce((n, s) => n + stepTime(s), 0);
function wait(ms: number) {
  for (let left = ms; left > 0; left -= 10) act(() => { vi.advanceTimersByTime(Math.min(10, left)); });
}
function openSlide(n: number) {
  vi.useFakeTimers();
  drawOnboarding();
  for (let i = 0; i < n; i++) fireEvent.click(screen.getByRole("button", { name: "다음" }));
}

describe("온보딩 폰: 슬라이드마다 폰 한 대가 실제 동작을 밝은 화면 → 테마 버튼 → 어두운 화면 순서로 보여 준다", () => {
  it("1번 글쓰기: 제목·본문을 한 글자씩 쓰고, 위치 추가로 지도를, 사진 버튼으로 사진을 넣은 뒤 어두운 화면 빈 글부터 다시 쓴다", () => {
    openSlide(0);
    expect(document.querySelectorAll(".ob-phone")).toHaveLength(1);
    expect(phone().dataset.tone).toBe("light");
    expect(inPhone().getByText("제목")).toBeTruthy();
    wait(until(EDITOR_STEPS, "title") + 4 * TYPE_MS);
    expect(phone().querySelector(".ob-ed-title")!.textContent).toBe(EDITOR_TEXT.title.slice(0, 4));
    wait(until(EDITOR_STEPS, "tapPlace") - until(EDITOR_STEPS, "title") - 4 * TYPE_MS);
    expect(phone().querySelector(".ob-ed-text")!.textContent).toBe(EDITOR_TEXT.body);
    expect(phone().querySelector(".ob-ed-place .ob-tap")).toBeTruthy();
    wait(until(EDITOR_STEPS, "placed") - until(EDITOR_STEPS, "tapPlace"));
    expect(inPhone().getByText(EDITOR_TEXT.place)).toBeTruthy();
    expect(phone().querySelector(".ob-popup")).toBeNull();
    wait(until(EDITOR_STEPS, "photo") - until(EDITOR_STEPS, "placed"));
    expect(phone().querySelector(".ob-ed-photo")!.getAttribute("src")).toBe(EDITOR_TEXT.photo);
    wait(until(EDITOR_STEPS, "tapTheme") - until(EDITOR_STEPS, "photo"));
    expect(phone().querySelector(".ob-ed-tools .ob-tap")).toBeTruthy();
    wait(loop(EDITOR_STEPS) - until(EDITOR_STEPS, "tapTheme"));
    expect(phone().dataset.tone).toBe("dark");
    expect(inPhone().getByText("제목")).toBeTruthy();
    expect(phone().querySelector(".ob-ed-photo")).toBeNull();
    wait(loop(EDITOR_STEPS));
    expect(phone().dataset.tone).toBe("light");
  });

  it("2번 카테고리: 내 블로그에서 '전체글'을 누르면 카테고리가 열리고, 여행을 누르면 여행 글만 남는다", () => {
    openSlide(1);
    const titles = () => [...phone().querySelectorAll(".ob-list b")].map((b) => b.textContent);
    const mine = POSTS.filter((p) => p.userId === ME);
    expect(titles()).toEqual(mine.map((p) => p.title));
    wait(until(ORGANIZE_STEPS, "tapAll"));
    expect(phone().querySelector(".ob-blog-bar .ob-tap")).toBeTruthy();
    wait(until(ORGANIZE_STEPS, "sheet") - until(ORGANIZE_STEPS, "tapAll"));
    expect(inPhone().getByText("카테고리")).toBeTruthy();
    wait(until(ORGANIZE_STEPS, "filtered") - until(ORGANIZE_STEPS, "sheet"));
    expect(inPhone().queryByText("카테고리")).toBeNull();
    expect(titles()).toEqual(mine.filter((p) => p.category === ORGANIZE_CATEGORY).map((p) => p.title));
    expect(phone().querySelector(".ob-blog-bar")!.textContent).toBe(ORGANIZE_CATEGORY + " ");
    wait(loop(ORGANIZE_STEPS) - until(ORGANIZE_STEPS, "filtered"));
    expect(phone().dataset.tone).toBe("dark");
    expect(titles()).toHaveLength(mine.length);
  });

  it("3번 댓글·알림: 글을 내리다 말풍선을 누르면 댓글창이 올라오고, 종을 누르면 알림이 나온다", () => {
    openSlide(2);
    expect(phone().querySelector(".ob-post-scroll.is-down")).toBeNull();
    wait(until(SOCIAL_STEPS, "tapComment"));
    expect(phone().querySelector(".ob-post-scroll.is-down")).toBeTruthy();
    wait(until(SOCIAL_STEPS, "sheet") - until(SOCIAL_STEPS, "tapComment"));
    expect(inPhone().getByText("오늘 저녁 메뉴 정해졌네요.")).toBeTruthy();
    wait(until(SOCIAL_STEPS, "tapBell") - until(SOCIAL_STEPS, "sheet"));
    expect(phone().querySelector(".ob-sheet")).toBeNull();
    expect(phone().querySelector(".ob-tab-bell .ob-tap")).toBeTruthy();
    wait(until(SOCIAL_STEPS, "notice") - until(SOCIAL_STEPS, "tapBell"));
    expect(inPhone().getByText("알림")).toBeTruthy();
    expect(phone().querySelectorAll(".ob-notice li")).toHaveLength(NOTICES.length);
    wait(loop(SOCIAL_STEPS) - until(SOCIAL_STEPS, "notice"));
    expect(phone().dataset.tone).toBe("dark");
    expect(phone().querySelector(".ob-notice")).toBeNull();
  });

  it("4번 채팅: 질문 → 답 → 부러움 → 작성자 사진이 하나씩 올라오고, 어두운 화면에서 빈 대화부터 다시 한다", () => {
    openSlide(3);
    const chat = () => screen.getByTestId("ob-chat");
    expect(chat().children).toHaveLength(0);
    CHAT_SCRIPT.forEach((line, i) => {
      wait(until(CHAT_STEPS, `msg${i}`) - (i ? until(CHAT_STEPS, `msg${i - 1}`) : 0));
      if (line.text) expect(within(chat()).getByText(line.text)).toBeTruthy();
      else expect(within(chat()).getByAltText(line.photoAlt!)).toBeTruthy();
    });
    expect(chat().children).toHaveLength(CHAT_SCRIPT.length);
    wait(loop(CHAT_STEPS) - until(CHAT_STEPS, `msg${CHAT_SCRIPT.length - 1}`));
    expect(phone().dataset.tone).toBe("dark");
    expect(chat().children).toHaveLength(0);
  });

  it("움직임 줄이기를 켠 기기에서는 밝은 화면의 마지막 모습으로 멈춰 있다", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    openSlide(0);
    expect(phone().querySelector(".ob-ed-title")!.textContent).toBe(EDITOR_TEXT.title);
    expect(phone().querySelector(".ob-ed-photo")).toBeTruthy();
    wait(loop(EDITOR_STEPS));
    expect(phone().dataset.tone).toBe("light");
    vi.unstubAllGlobals();
  });
});

describe("이용약관·개인정보 처리방침", () => {
  it("각 화면이 제목·시행일·모든 조항과 푸터 링크를 그린다", () => {
    render(<TermsScreen />, "/terms");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("이용약관");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(TERMS.sections.length);
    expect(screen.getByText(/휴지통에 30일 동안 보관/)).toBeTruthy();
    cleanup();
    render(<PrivacyScreen />, "/privacy");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("개인정보 처리방침");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(PRIVACY.sections.length);
    expect(screen.getByText(/bcrypt 해시로만 저장/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "이용약관" }).getAttribute("href")).toBe("/terms");
  });
});
