// @vitest-environment jsdom
// 슬러그 주소로 글 열기(#353): /blog/p/<슬러그>는 GET /api/post-slug로 글 id를 찾은 뒤 그 글을 열고, 없는 슬러그는 "글이 없거나" 줄.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { render } from "./render";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));

const ID = "3f9a2c1b-0000-4000-8000-000000000001";
const SLUG = "슬러그-글-3f9a2c1b";
const POST = {
  id: ID, authorId: "u-slug", title: "슬러그로 연 글", visibility: "public", tags: ["제주", "여행 메모"], publishedAt: "2026-12-10T00:00:00.000Z", categoryId: null,
  doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "본문입니다" }] }] },
};

function serve() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const path = decodeURIComponent(String(input));
    calls.push(path);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === `/api/post-slug/${SLUG}`) return json(200, { data: { id: ID, slug: SLUG } });
    if (path.startsWith("/api/post-slug/")) return json(404, { error: { code: "NOT_FOUND", message: "글을 찾을 수 없습니다." } });
    if (path === `/api/posts/${ID}`) return json(200, { data: POST });
    if (path === `/api/posts/${ID}/comments`) return json(200, { data: [] });
    // Everything else the blog screen loads around the post is not part of this test.
    return json(404, { error: { code: "NOT_FOUND", message: "없음" } });
  }));
  return calls;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("슬러그 주소(#353)", () => {
  it("슬러그를 글 id로 바꿔 그 글을 연다", async () => {
    const calls = serve();
    render(<BlogApp slug={["p", SLUG]} category={null} />, `/blog/p/${SLUG}`);
    expect(await screen.findByText("슬러그로 연 글")).toBeTruthy();
    expect(calls).toContain(`/api/post-slug/${SLUG}`);
    expect(calls).toContain(`/api/posts/${ID}`);
  });

  it("본문 아래에 이 글의 태그가 보이고, 누르면 글쓴이 블로그의 그 태그 글로 간다", async () => {
    serve();
    render(<BlogApp slug={["p", ID]} category={null} />, `/blog/p/${ID}`);
    const tags = await screen.findByRole("list", { name: "이 글의 태그" });
    const links = [...tags.querySelectorAll("a")];
    expect(links.map((a) => a.textContent)).toEqual(["#제주", "#여행 메모"]);
    expect(links[1].getAttribute("href")).toBe(`/blog/u/u-slug?tag=${encodeURIComponent("여행 메모")}`);
  });

  it("id 주소는 슬러그를 묻지 않는다", async () => {
    const calls = serve();
    render(<BlogApp slug={["p", ID]} category={null} />, `/blog/p/${ID}`);
    expect(await screen.findByText("슬러그로 연 글")).toBeTruthy();
    expect(calls.some((c) => c.startsWith("/api/post-slug/"))).toBe(false);
  });

  it("없는 슬러그는 글이 없다고 보여 준다", async () => {
    serve();
    render(<BlogApp slug={["p", "없는-글-00000000"]} category={null} />, "/blog/p/없는-글-00000000");
    expect(await screen.findByText("글이 없거나 비공개 글이에요.")).toBeTruthy();
  });
});
