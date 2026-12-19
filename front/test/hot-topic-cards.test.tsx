// @vitest-environment jsdom
// 넓은 화면 홈: 오늘의 블로그는 맨 위 큰 추천 글이고, 핫토픽 카드는 오늘의 블로그가 있든 없든 4장(팀원 시안, 2026-12-19).
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { FEATURED } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);
const cards = () => document.querySelectorAll(".bp-hot-cards li").length;

it("핫토픽 카드는 4장, 오늘의 블로그는 ‹ › 로 넘긴다", () => {
  const { unmount } = render(<BlogApp slug={[]} category={null} />);
  expect(cards()).toBe(4);
  expect(screen.getByText(`1 / ${FEATURED.length}`)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "다음 추천 글" }));
  expect(screen.getByText(`2 / ${FEATURED.length}`)).toBeTruthy();
  unmount();
  const saved = FEATURED.splice(0, FEATURED.length);
  try { render(<BlogApp slug={[]} category={null} />); expect(cards()).toBe(4); expect(document.querySelector(".bp-featured")).toBeNull(); } finally { FEATURED.push(...saved); }
});
