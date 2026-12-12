// @vitest-environment jsdom
// 블로그 홈 FOCUS 카드의 ♡·💬 숫자(#438): 홈 응답(/api/home/picks)에는 숫자가 없으니 GET /api/post-counts로 받아야 하고,
// 피드에서 이미 받은 숫자를 홈 응답이 글을 다시 넣으며 0으로 지우면 안 된다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { render } from "./render";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));

const id = (n: number) => `4e8b1d2c-0000-4000-8000-00000000000${n}`;
const author = { id: "4e8b1d2c-0000-4000-8000-000000000009", nickname: "글쓴이", loginId: "writer" };
const post = (n: number, title: string) => ({ id: id(n), author, title, excerpt: `${title} 요약`, coverUrl: null, photo: null, publishedAt: `2026-12-0${n}T00:00:00.000Z` });

/** post-counts가 물어본 글마다: ♡ = 10 × n, 💬 = n. 물어본 id를 모두 기록한다. */
function serve(asked: string[]) {
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const path = decodeURIComponent(String(input));
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/feed") return json(200, { data: { items: [post(1, "첫 글")] } });
    if (path === "/api/home/hot-topics") return json(200, { data: [] });
    if (path === "/api/home/monthly-blogs") return json(200, { data: [] });
    if (path === "/api/home/picks") return json(200, { data: { featured: [], hot: [], focus: [{ title: "겨울 여행", lead: "고른 글", posts: [post(1, "첫 글"), post(4, "넷째 글")] }] } });
    if (path.startsWith("/api/post-counts?ids=")) {
      const ids = path.slice("/api/post-counts?ids=".length).split(",");
      asked.push(...ids);
      return json(200, { data: { items: ids.map((x) => { const n = Number(x.slice(-1)); return { postId: x, likeCount: 10 * n, liked: false, commentCount: n, bookmarked: false }; }) } });
    }
    return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("블로그 홈 FOCUS 카드 숫자", () => {
  it("피드에 있던 글도, 홈에서 처음 받은 글도 post-counts 숫자를 보인다", async () => {
    const asked: string[] = [];
    serve(asked);
    render(<App />, "/blog");
    const focus = await screen.findByRole("region", { name: "겨울 여행" });
    const card = (title: string) => within(focus).getByRole("article", { name: title });
    // 피드에서 숫자를 받은 글: 홈 응답이 다시 넣어도 0으로 지워지지 않는다.
    await waitFor(() => expect(card("첫 글").querySelector(".bp-row-count")!.textContent).toBe("10"));
    expect(within(card("첫 글")).getByRole("link", { name: "댓글 1개" })).toBeTruthy();
    // 홈에서 처음 받은 글: 홈을 읽은 뒤 post-counts로 숫자를 받는다.
    await waitFor(() => expect(card("넷째 글").querySelector(".bp-row-count")!.textContent).toBe("40"));
    expect(within(card("넷째 글")).getByRole("link", { name: "댓글 4개" })).toBeTruthy();
    expect(asked).toContain(id(4));
  }, 20000);
});
