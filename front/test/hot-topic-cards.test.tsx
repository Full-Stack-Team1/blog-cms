// @vitest-environment jsdom
// 넓은 화면 핫토픽 카드 수: 오늘의 블로그가 있으면 3장, 없으면 4장(팀장 2026-12-16).
import { afterEach, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { render } from "./render";
import { FEATURED } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);
const cards = () => document.querySelectorAll(".bp-hot-cards li").length;

it("오늘의 블로그가 있으면 3장, 없으면 4장", () => {
  const { unmount } = render(<BlogApp slug={[]} category={null} />);
  expect(cards()).toBe(3);
  unmount();
  const saved = FEATURED.splice(0, FEATURED.length);
  try { render(<BlogApp slug={[]} category={null} />); expect(cards()).toBe(4); } finally { FEATURED.push(...saved); }
});
