// @vitest-environment jsdom
// 로그아웃 블로그 홈(#448): /api/me가 401이면 홈을 바로 그리는데, 서버 목록이 오기 전에도 예시(더미) 핫토픽·이달의 블로그·FOCUS가
// 보이면 안 된다. 서버 답이 오면 그 내용만 보인다. #456부터는 홈 목록이 다 올 때까지 홈을 그리지 않는다(CLS).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { render } from "./render";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));

const author = { id: "5d7c2a1e-0000-4000-8000-000000000009", nickname: "글쓴이", loginId: "writer" };
const post = { id: "5d7c2a1e-0000-4000-8000-000000000001", author, title: "서버 글", excerpt: "서버 글 요약", coverUrl: null, photo: null, publishedAt: "2026-12-01T00:00:00.000Z" };
const STAND_INS = ["가을 산책", "하나의 여행 노트", "주말에 떠나기 좋은 곳"];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("로그아웃 블로그 홈의 예시 데이터", () => {
  it("서버 목록이 오기 전에는 예시 핫토픽·이달의 블로그·FOCUS를 그리지 않고, 온 뒤에는 서버 내용을 그린다", async () => {
    let release!: () => void;
    const held = new Promise<void>((ok) => { release = ok; });
    const fetch = vi.fn(async (input: string) => {
      const path = decodeURIComponent(String(input));
      const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (path === "/api/me") return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
      await held; // 홈 목록 응답은 붙잡아 둔다: 그 사이 화면을 본다.
      if (path === "/api/feed") return json(200, { data: { items: [post] } });
      if (path === "/api/home/hot-topics") return json(200, { data: [{ topic: "서버 주제", posts: [post] }] });
      if (path === "/api/home/monthly-blogs") return json(200, { data: [] });
      if (path.startsWith("/api/post-counts")) return json(200, { data: { items: [] } });
      return json(401, { error: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } });
    });
    vi.stubGlobal("fetch", fetch);
    const fetchCalls = () => fetch.mock.calls.map(([input]) => decodeURIComponent(String(input)));
    render(<App />, "/blog");
    await waitFor(() => expect(fetchCalls()).toContain("/api/feed")); // /api/me 401 뒤 홈 목록을 묻는 중
    expect(screen.queryByRole("heading", { name: "이웃새글" })).toBeNull(); // 아직 홈을 그리지 않음
    for (const name of STAND_INS) expect(screen.queryByText(name)).toBeNull();
    release();
    await screen.findByRole("heading", { name: "이웃새글" });
    await waitFor(() => expect(screen.getByRole("region", { name: "핫토픽" }).textContent).toContain("서버 주제"));
    for (const name of STAND_INS) expect(screen.queryByText(name)).toBeNull();
  }, 20000);
});
