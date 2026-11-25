// @vitest-environment jsdom
// 로그인 화면(/login): Google 로그인 버튼 주소, 돌아갈 주소 검사, 오류 문구 (button_action.md 9).
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import LoginScreen from "../src/screens/login";
import { GOOGLE_START_PATH, LOGIN_ERRORS, LOGIN_ERROR_FALLBACK, googleStartHref, safeNext } from "../src/utils/login";
import { render } from "./render";

afterEach(cleanup);

const googleLink = () => screen.getByRole("link", { name: "Google로 계속하기" });

describe("로그인 화면", () => {
  it("Google 버튼은 로그인 시작 API로 가고, 돌아갈 주소가 없으면 블로그 첫 화면으로 돌아온다", () => {
    render(<LoginScreen />, "/login");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("환영해요");
    expect(googleLink().getAttribute("href")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog`);
  });

  it("?next=에 사이트 안 주소가 있으면 로그인 후 그 주소로 돌아온다", () => {
    render(<LoginScreen />, "/login?next=%2Fblog%2Fwrite");
    expect(googleLink().getAttribute("href")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog%2Fwrite`);
  });

  it("오류 코드가 있으면 정해진 문구만 보이고, 모르는 코드는 주소의 글자 대신 기본 문구를 보인다", () => {
    render(<LoginScreen />, "/login?error=denied");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_ERRORS.denied);
    cleanup();
    render(<LoginScreen />, "/login?error=%EA%B0%80%EC%A7%9C%20%EC%95%88%EB%82%B4");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_ERROR_FALLBACK);
  });

  it("오류가 없으면 오류 상자를 그리지 않고, 둘러보기 링크는 블로그 첫 화면으로 간다", () => {
    render(<LoginScreen />, "/login");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "로그인 없이 둘러보기" }).getAttribute("href")).toBe("/blog");
  });
});

describe("돌아갈 주소 검사(safeNext)", () => {
  it("다른 사이트로 보내는 주소는 받지 않는다", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "blog", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/blog");
    }
  });

  it("사이트 안 주소는 그대로 쓰고, 버튼 주소에서는 인코딩된다", () => {
    expect(safeNext("/blog/p/1?x=1")).toBe("/blog/p/1?x=1");
    expect(googleStartHref("/blog/p/1?x=1")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog%2Fp%2F1%3Fx%3D1`);
  });
});
