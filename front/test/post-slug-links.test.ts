// 명세 (3)-필수2 "슬러그 기반 URL": a post the screen got from the server links to /blog/p/<slug>, and that address opens
// the same post without asking the server again. A post with no slug yet keeps its id address.
import { describe, expect, it } from "vitest";
import { blogHref, idOfKnownSlug, parseBlogPath, rememberSlug } from "@/utils/blog-routes";

describe("글 주소는 슬러그", () => {
  it("모르는 글은 id 주소", () => {
    expect(blogHref.post("p-unknown")).toBe("/blog/p/p-unknown");
  });

  it("서버가 slug를 준 글은 슬러그 주소(한글은 주소용으로 바꿔서)", () => {
    rememberSlug("0193a1b2-c3d4", "제주-여행-0193a1b2");
    expect(blogHref.post("0193a1b2-c3d4")).toBe(`/blog/p/${encodeURIComponent("제주-여행-0193a1b2")}`);
    expect(blogHref.postComments("0193a1b2-c3d4")).toBe(`/blog/p/${encodeURIComponent("제주-여행-0193a1b2")}#comments`);
    expect(idOfKnownSlug("제주-여행-0193a1b2")).toBe("0193a1b2-c3d4");
  });

  it("slug가 null이면 그대로 id 주소", () => {
    rememberSlug("p-draft", null);
    expect(blogHref.post("p-draft")).toBe("/blog/p/p-draft");
  });

  it("슬러그 주소도 글 화면으로 읽는다", () => {
    expect(parseBlogPath(["p", "제주-여행-0193a1b2"], null)).toEqual({ screen: "post", id: "제주-여행-0193a1b2" });
  });
});
