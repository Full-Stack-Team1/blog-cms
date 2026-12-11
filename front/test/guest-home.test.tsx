// @vitest-environment jsdom
// 로그인 없이 블로그 첫 화면 보기(#417): /blog는 로그인하지 않아도 보이고(핫토픽 쪽 넘김은 그대로), 글·버튼을 누르면 로그인으로 가며
// 로그인 뒤 누른 곳으로 돌아온다. 첫 화면은 인기글이 이웃새글보다 위다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { render } from "./render";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));

const id = (n: number) => `3f9a2c1b-0000-4000-8000-00000000000${n}`;
const author = { id: "9f9a2c1b-0000-4000-8000-000000000009", nickname: "글쓴이", loginId: "writer" };
const post = (n: number, title: string) => ({ id: id(n), author, title, excerpt: `${title} 요약`, coverUrl: null, photo: null, publishedAt: `2026-12-0${n}T00:00:00.000Z` });

function serve() {
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const path = decodeURIComponent(String(input));
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/me") return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
    if (path === "/api/feed") return json(200, { data: { items: [post(1, "첫 글"), post(2, "둘째 글"), post(3, "셋째 글")] } });
    if (path === "/api/home/hot-topics") return json(200, { data: [{ topic: "여행", posts: [post(1, "첫 글")] }, { topic: "요리", posts: [post(2, "둘째 글")] }] });
    if (path === "/api/home/monthly-blogs") return json(200, { data: [] });
    if (path.startsWith("/api/post-counts")) return json(200, { data: { items: [1, 2, 3].map((n) => ({ postId: id(n), likeCount: n, liked: false, commentCount: 0, bookmarked: false })) } });
    return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
  }));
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

describe("로그인 없이 블로그 첫 화면", () => {
  it("/blog가 열리고 인기글이 이웃새글보다 위, 이웃새글 자리는 로그인 안내", async () => {
    serve();
    draw("/blog");
    await screen.findByRole("heading", { name: "이웃새글" });
    const popular = screen.getByRole("heading", { name: "인기글" });
    const neighbor = screen.getByRole("heading", { name: "이웃새글" });
    expect(popular.compareDocumentPosition(neighbor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(neighbor.closest("section")!.textContent).toContain("로그인하여 이웃새글을 확인해 보세요");
    await waitFor(() => expect(within(popular.closest("section")!).getByText("셋째 글")).toBeTruthy());
    expect(screen.getByTestId("where").textContent).toBe("/blog");
    expect(screen.queryByRole("search")).toBeNull();
  });

  it("핫토픽 쪽을 넘기면 글이 바뀌고 로그인으로 가지 않는다", async () => {
    serve();
    draw("/blog");
    const hot = await screen.findByRole("region", { name: "핫토픽" });
    await waitFor(() => expect(within(hot).getByText("첫 글")).toBeTruthy());
    fireEvent.click(within(hot).getByRole("tab", { name: "2" }));
    expect(within(hot).getByText("둘째 글")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/blog");
  });

  it("글을 누르면 로그인으로 가고, 로그인 뒤 그 글로 돌아올 주소를 단다", async () => {
    serve();
    draw("/blog");
    const popular = (await screen.findByRole("heading", { name: "인기글" })).closest("section")!;
    const link = await waitFor(() => within(popular).getByRole("link", { name: /셋째 글/ }));
    fireEvent.click(link);
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe(`/login?${new URLSearchParams({ next: link.getAttribute("href")! })}`));
  });

  it("첫 화면 말고 다른 블로그 주소는 그대로 로그인으로 간다", async () => {
    serve();
    draw("/blog/explore");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe(`/login?${new URLSearchParams({ next: "/blog/explore" })}`));
  });
});
