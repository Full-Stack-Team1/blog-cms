// @vitest-environment jsdom
// 탐색 정렬 (#609): [정확도순]은 검색어가 있을 때만 보이고, 누르면 서버에 sort=accuracy로 묻는다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { render } from "./render";

vi.mock("@/utils/local-auth", async (real) => ({ ...(await real<typeof import("@/utils/local-auth")>()), usesLocalAuth: () => false }));
import { ExplorePage } from "../src/screens/blog-explore";
import { BlogContext, type BlogCtx } from "../src/contexts/blog-context";

const ctx = { b: { say: () => {} }, meName: "나", phone: false, dark: false, setDark: () => {} } as unknown as BlogCtx;
const open = (path: string) => render(<BlogContext.Provider value={ctx}><ExplorePage /></BlogContext.Provider>, path);

const asked: string[] = [];
beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    if (String(path).startsWith("/api/search")) asked.push(new URLSearchParams(String(path).split("?")[1]).get("sort") ?? "");
    return new Response(JSON.stringify({ data: String(path).startsWith("/api/search") ? [] : null, nextCursor: null }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("탐색 정렬", () => {
  it("검색어가 없으면 최신순·인기순만 있다", () => {
    open("/blog/explore");
    expect(screen.queryByRole("button", { name: "정확도순" })).toBeNull();
    expect(screen.getByRole("button", { name: "최신순" }).getAttribute("aria-pressed")).toBe("true");
  });
  it("검색어가 있으면 정확도순을 고를 수 있고, 검색어를 지우면 최신순으로 돌아간다", async () => {
    open("/blog/explore?q=제주");
    fireEvent.click(await screen.findByRole("button", { name: "정확도순" }));
    await waitFor(() => expect(asked.at(-1)).toBe("accuracy"));
    fireEvent.change(screen.getByRole("searchbox", { name: "블로그 글 검색" }), { target: { value: "" } });
    await waitFor(() => expect(asked.at(-1)).toBe("latest"));
    expect(screen.getByRole("button", { name: "최신순" }).getAttribute("aria-pressed")).toBe("true");
  });
});
