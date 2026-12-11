// @vitest-environment jsdom
// 로그인 없이 공개 글 보기(#357): 로그인하지 않은 사람은 /blog/p/<id·슬러그>에서 공개 글 본문만 보고, 다른 주소는 모두 로그인으로 간다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { render } from "./render";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));

const ID = "3f9a2c1b-0000-4000-8000-000000000002";
const SLUG = "공개-글-3f9a2c1b";
const PRIVATE_ID = "4f9a2c1b-0000-4000-8000-000000000003";
const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "누구나 읽는 본문" }] }] };

function serve() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const path = decodeURIComponent(String(input));
    calls.push(path);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/me") return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
    if (path === `/api/post-slug/${SLUG}`) return json(200, { data: { id: ID, slug: SLUG } });
    if (path === `/api/posts/${ID}`) return json(200, { data: { id: ID, authorId: "u-1", title: "공개 글", doc, visibility: "public", tags: [], publishedAt: "2026-12-10T00:00:00.000Z" } });
    return json(404, { error: { code: "NOT_FOUND", message: "없음" } });
  }));
  return calls;
}

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}
const draw = (path: string) => render(<><App /><Routes><Route path="*" element={<Where />} /></Routes></>, path);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("로그인 없이 공개 글 보기(#357)", () => {
  it("슬러그 주소는 공개 글 본문만 보여 주고, 공감·댓글은 로그인으로 안내한다", async () => {
    const calls = serve();
    draw(`/blog/p/${SLUG}`);
    expect(await screen.findByRole("heading", { name: "공개 글" })).toBeTruthy();
    expect(screen.getByText("누구나 읽는 본문")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "댓글" })).toBeNull();
    const login = screen.getAllByRole("link", { name: "로그인" })[0];
    expect(login.getAttribute("href")).toBe(`/login?next=${encodeURIComponent(`/blog/p/${SLUG}`)}`);
    expect(calls.filter((c) => c.includes("/comments"))).toEqual([]);
  });

  it("id 주소도 열리고, 읽을 수 없는 글은 본문 없이 로그인을 안내한다", async () => {
    serve();
    draw(`/blog/p/${ID}`);
    expect(await screen.findByText("누구나 읽는 본문")).toBeTruthy();
    cleanup();
    draw(`/blog/p/${PRIVATE_ID}`);
    expect(await screen.findByText(/로그인해야 볼 수 있는 글/)).toBeTruthy();
  });

  it("글 말고 다른 블로그 주소는 로그인으로 보낸다", async () => {
    serve();
    draw("/blog/u/someone");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe(`/login?next=${encodeURIComponent("/blog/u/someone")}`));
  });
});
