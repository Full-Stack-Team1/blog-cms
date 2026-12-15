// @vitest-environment jsdom
// 시작 애니메이션 (front/public/intro.js): 홈으로 처음 들어올 때 한 번만 나오고, 누르면 건너뛴다.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const source = readFileSync("public/intro.js", "utf8");
const enter = (path: string) => { history.replaceState(null, "", path); new Function(source)(); return shown(); };
const shown = () => document.getElementById("registro-intro") !== null;
const reduceMotion = (on: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: on }));

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
  sessionStorage.clear();
  // jsdom은 SVG 길이를 재지 못한다.
  Object.assign(SVGElement.prototype, { getTotalLength: () => 10, getPointAtLength: () => ({ x: 0, y: 0 }) });
});
afterEach(() => {
  document.getElementById("registro-intro")?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("시작 애니메이션", () => {
  it.each(["/", "/blog", "/blog/"])("%s로 처음 들어오면 나온다", (path) => {
    expect(enter(path)).toBe(true);
  });

  it.each(["/blog/p/글-주소", "/login", "/terms", "/moderator", "/blog/me"])("%s로 들어오면 나오지 않고, 그 뒤 홈에서도 나오지 않는다", (path) => {
    expect(enter(path)).toBe(false);
    expect(enter("/blog")).toBe(false);
  });

  it("한 번 보면 다시 나오지 않지만 ?intro=1이면 나온다", () => {
    enter("/blog");
    document.getElementById("registro-intro")?.remove();
    expect(enter("/blog")).toBe(false);
    expect(enter("/blog?intro=1")).toBe(true);
  });

  it("누르거나 키를 치면 건너뛴다", () => {
    enter("/blog");
    document.getElementById("registro-intro")?.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(400);
    expect(shown()).toBe(false);
    enter("/blog?intro=1");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    vi.advanceTimersByTime(400);
    expect(shown()).toBe(false);
  });

  it("기기에서 동작 줄이기를 켰으면 나오지 않는다", () => {
    reduceMotion(true);
    expect(enter("/blog")).toBe(false);
  });
});
