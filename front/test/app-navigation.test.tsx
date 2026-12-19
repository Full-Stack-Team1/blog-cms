// @vitest-environment jsdom
// 앱 안 이동은 라우터로 해야 한다. 예전에는 글쓰기 로고·취소가 <a href>라서 페이지를 새로 불러와 다크 테마가 풀렸다(2026-11-23).
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);

it("글쓰기에서 다크로 바꾸고 로고를 누르면 다크 그대로 블로그 첫 화면으로 간다", async () => {
  render(<MemoryRouter initialEntries={["/blog/write"]}><App /></MemoryRouter>);
  // The writing screen loads on its own (App.tsx lazy), so wait for it.
  fireEvent.click(await screen.findByRole("button", { name: "다크 테마로 바꾸기" }, { timeout: 10000 }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(screen.getByRole("link", { name: "블로그 홈" }));
  expect(await screen.findByRole("button", { name: "밝은 테마로" })).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

it("왼쪽 블로그 메뉴는 항목마다 아이콘이 있다 (#603)", async () => {
  render(<MemoryRouter initialEntries={["/blog/u/hana"]}><App /></MemoryRouter>);
  const side = await screen.findByRole("complementary", { name: "블로그 사이드바" }, { timeout: 10000 });
  const links = [...side.querySelectorAll('nav[aria-label="블로그 메뉴"] li a')];
  expect(links.map((a) => a.textContent)).toEqual(["내 블로그", "홈", "탐색", "이달의 블로그", "레지스트로 소식", "알림", "글쓰기", "이웃목록", "댓글", "통계", "홈편집", "휴지통"]);
  expect(links.every((a) => a.querySelector("svg"))).toBe(true);
});
