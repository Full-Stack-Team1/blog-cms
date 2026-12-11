// 문의하기·고객센터(#435): 주소와 시각 표시.
import { describe, expect, it } from "vitest";
import { blogHref, parseBlogPath } from "@/utils/blog-routes";
import { supportTime } from "@/utils/support";

describe("문의하기 주소", () => {
  it("목록과 대화", () => {
    expect(blogHref.support()).toBe("/blog/support");
    expect(blogHref.support("a-1")).toBe("/blog/support/a-1");
    expect(parseBlogPath(["support"])).toEqual({ screen: "support", id: null });
    expect(parseBlogPath(["support", "a-1"])).toEqual({ screen: "support", id: "a-1" });
  });
  it("시각은 한국 시각 MM.DD HH:mm", () => {
    expect(supportTime("2026-12-11T04:05:00.000Z")).toBe("12.11 13:05");
  });
});
