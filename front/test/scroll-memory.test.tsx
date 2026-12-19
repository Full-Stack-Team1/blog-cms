// @vitest-environment jsdom
// 페이지 이동과 방문 기록별 스크롤 복원(button_action.md): 새 방문은 맨 위, 뒤로·앞으로가기는 그 방문에서 보던 위치.
// 같은 주소라도 방문 기록마다 위치가 따로다. 💬(#comments) 새 방문은 댓글로 내려가고, 뒤로·앞으로 돌아오면 저장된 위치가 먼저다.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { App } from "../src/app";
import "./render"; // the screens downloaded later are ready

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));

let nav: NavigateFunction;
let path = "";
function Grab() {
  nav = useNavigate();
  const l = useLocation();
  path = l.pathname + l.hash;
  return null;
}
// Each test starts a new history: the first entry gets its own key (MemoryRouter would call it "default" every time).
let tab = 0;
const draw = (start: string) => {
  const [pathname, hash = ""] = start.split("#");
  return render(<MemoryRouter initialEntries={[{ pathname, hash: hash && `#${hash}`, key: `tab${++tab}` }]}><App /><Grab /></MemoryRouter>);
};
/** A link, menu or search: a new visit. */
const visit = (to: string) => act(() => { nav(to); });
const back = () => act(() => { nav(-1); });
const forward = () => act(() => { nav(1); });
/** The reader scrolls the page. */
const read = (y: number) => act(() => { window.scrollTo(0, y); });

// jsdom has no ResizeObserver: keep the callbacks so a test can say "the page just grew" (pictures loaded).
let grow: (() => void)[] = [];
class FakeResizeObserver {
  cb: () => void;
  constructor(cb: () => void) { this.cb = cb; }
  observe() { grow.push(this.cb); }
  disconnect() { grow = grow.filter((f) => f !== this.cb); }
}
beforeEach(() => {
  grow = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  window.scrollTo(0, 0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("사진이 3초보다 늦게 떠도 사용자 조작 전까지 저장 위치를 복원한다", () => {
  vi.useFakeTimers();
  draw("/blog/p/s1");
  read(500);
  visit("/blog/p/j2");
  back();
  act(() => { vi.advanceTimersByTime(5000); });
  Object.defineProperty(window, "scrollY", { value: 120, configurable: true, writable: true });
  act(() => { grow.forEach((f) => f()); });
  expect(window.scrollY).toBe(500);
  act(() => { window.dispatchEvent(new Event("touchstart")); });
  read(250);
  act(() => { grow.forEach((f) => f()); });
  expect(window.scrollY).toBe(250);
});

it("A 열기 → 맨 위, A 중간에서 B 열기 → 맨 위, B 끝에서 뒤로 → A 중간, 앞으로 → B 끝", () => {
  draw("/blog");
  read(2000);
  visit("/blog/p/s1");
  expect(window.scrollY).toBe(0);
  read(500);
  visit("/blog/p/j2");
  expect(window.scrollY).toBe(0);
  read(900);
  back();
  expect(path).toBe("/blog/p/s1");
  expect(window.scrollY).toBe(500);
  forward();
  expect(path).toBe("/blog/p/j2");
  expect(window.scrollY).toBe(900);
  back();
  back();
  expect(path).toBe("/blog");
  expect(window.scrollY).toBe(2000);
});

it("목록을 내린 뒤 글 링크를 누르면 글이 맨 위부터 보인다", () => {
  draw("/blog");
  read(1500);
  act(() => { fireEvent.click(document.querySelector('main a[href="/blog/p/s1"]')!); });
  expect(path).toBe("/blog/p/s1");
  expect(window.scrollY).toBe(0);
});

it("같은 글을 두 번 방문하면 방문 기록마다 위치를 따로 기억한다", () => {
  draw("/blog/p/s1");
  read(500);
  visit("/blog/p/j2");
  read(200);
  visit("/blog/p/s1");
  expect(window.scrollY).toBe(0);
  read(300);
  back();
  expect(window.scrollY).toBe(200);
  back();
  expect(path).toBe("/blog/p/s1");
  expect(window.scrollY).toBe(500);
  forward();
  forward();
  expect(path).toBe("/blog/p/s1");
  expect(window.scrollY).toBe(300);
});

it("💬(#comments) 새 방문은 댓글로 내려가고, 뒤로·앞으로 돌아오면 그 방문에서 보던 위치가 먼저다", async () => {
  const toComments = vi.fn();
  Element.prototype.scrollIntoView = toComments;
  draw("/blog");
  read(1200);
  visit("/blog/p/s1#comments");
  await waitFor(() => expect(toComments).toHaveBeenCalledTimes(1));
  expect((toComments.mock.instances[0] as unknown as Element).id).toBe("comments");
  read(700);
  visit("/blog/p/j2");
  back();
  expect(path).toBe("/blog/p/s1#comments");
  expect(window.scrollY).toBe(700);
  await new Promise((r) => requestAnimationFrame(r));
  expect(toComments).toHaveBeenCalledTimes(1);
});

it("돌아온 뒤 그림이 늦게 떠 페이지가 자라도 위치를 지키고, 사용자가 움직이면 그때부터는 따라가지 않는다", () => {
  draw("/blog/p/s1");
  read(500);
  visit("/blog/p/j2");
  back();
  expect(window.scrollY).toBe(500);
  // The page was still short, so the browser had clamped the position; then pictures load and the page grows.
  Object.defineProperty(window, "scrollY", { value: 120, configurable: true, writable: true });
  act(() => { grow.forEach((f) => f()); });
  expect(window.scrollY).toBe(500);
  // The reader scrolls with the wheel: later growth no longer pulls the page back.
  act(() => { window.dispatchEvent(new Event("wheel")); });
  read(800);
  act(() => { grow.forEach((f) => f()); });
  expect(window.scrollY).toBe(800);
  visit("/blog/p/j2");
  back();
  expect(window.scrollY).toBe(800);
});
