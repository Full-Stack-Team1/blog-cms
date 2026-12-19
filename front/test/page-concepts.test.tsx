// @vitest-environment jsdom
// 화면별 컨셉(#574·#577): 화면 이름이 data-screen으로 붙고, 휴대폰은 is-phone이라 넓은 화면 배치(:not(.is-phone))가 붙지 않는다.
// 홈 맨 위 오늘의 블로그는 편지 한 통으로 그린다.
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { render } from "./render";
import { FEATURED } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";

const phone = vi.hoisted(() => ({ on: false }));
vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => phone.on }));
afterEach(() => { cleanup(); phone.on = false; });
const root = () => document.querySelector(".bl")!;

it("넓은 화면: 내 블로그는 data-screen=blog, is-wide", () => {
  render(<BlogApp slug={["me"]} category={null} />);
  expect(root().getAttribute("data-screen")).toBe("blog");
  expect(root().classList.contains("is-wide")).toBe(true);
});

it("휴대폰: 같은 화면이어도 is-phone이라 넓은 화면 배치가 붙지 않는다", () => {
  phone.on = true;
  render(<BlogApp slug={["me"]} category={null} />);
  expect(root().getAttribute("data-screen")).toBe("blog");
  expect(root().classList.contains("is-phone")).toBe(true);
  expect(root().matches(':not(.is-phone)[data-screen="blog"]')).toBe(false);
});

it("넓은 화면 홈: 오늘의 블로그는 편지(새 편지 n통, 날짜 칸 8개, 받는 사람)", () => {
  render(<BlogApp slug={[]} category={null} />);
  expect(screen.getByRole("heading", { name: `새 편지가 ${FEATURED.length}통 왔습니다` })).toBeTruthy();
  expect(document.querySelectorAll(".bp-letter-date i").length).toBe(8);
  expect(document.querySelector(".bp-letter-to")?.textContent).toContain("받는 사람");
});
