// @vitest-environment jsdom
// FOCUS 묶음이 여럿이어도 FOCUS 표시는 첫 묶음 위에 한 번만 나온다(팀장 2026-12-19).
import { afterEach, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { render } from "./render";
import { FOCUS } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";
import { vi } from "vitest";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));

afterEach(cleanup);

it("묶음이 3개여도 FOCUS 표시는 하나", () => {
  const saved = FOCUS.splice(0, FOCUS.length);
  const ids = saved.flatMap((f) => f.postIds);
  FOCUS.push(...["가", "나", "다"].map((t) => ({ title: `묶음 ${t}`, lead: "소개", postIds: ids.slice(0, 2) })));
  try {
    render(<BlogApp slug={[]} category={null} />);
    expect(document.querySelectorAll(".bp-focus").length).toBe(3);
    expect(document.querySelectorAll(".bp-focus-tag").length).toBe(1);
    expect(document.querySelector(".bp-focus")!.querySelector(".bp-focus-tag")).not.toBeNull();
  } finally { FOCUS.splice(0, FOCUS.length, ...saved); }
});
