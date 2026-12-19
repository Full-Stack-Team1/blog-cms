// @vitest-environment jsdom
// 운영자 화면이 429 등으로 값을 못 받았을 때 (#607): 예시 숫자를 보이지 않고 이유와 [다시 시도]를 보인다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { render } from "./render";

vi.mock("@/utils/local-auth", async (real) => ({ ...(await real<typeof import("@/utils/local-auth")>()), usesLocalAuth: () => false }));
import { OperatorHome } from "../src/screens/operator/home";
import ModeratorPostsPage from "../src/screens/operator/console/web/app/moderator/posts/page";
import ModeratorBannedWordsPage from "../src/screens/operator/console/web/app/moderator/banned-words/page";

const LIMITED = "요청이 많습니다. 1분 후 다시 시도해 주세요.";
let limited = true;
const calls: string[] = [];
let answer: (path: string) => unknown = () => null;
beforeEach(() => {
  limited = true;
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    calls.push(String(path));
    return limited ? new Response(JSON.stringify({ code: "TOO_MANY_REQUESTS", error: LIMITED }), { status: 429 }) : new Response(JSON.stringify({ data: answer(String(path)) }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("운영 홈", () => {
  it("429면 예시 숫자 없이 이유와 [다시 시도]를 보이고, 다시 부르면 채워진다", async () => {
    render(<OperatorHome />, "/moderator");
    expect((await screen.findByRole("alert")).textContent).toContain(LIMITED);
    expect(screen.queryByText("18,420")).toBeNull();
    expect(screen.queryByText(/예시 데이터/)).toBeNull();
    const before = calls.length;
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(calls.length).toBe(before + 1));
  });
});

describe("운영자 목록", () => {
  it("글 관리: 429 뒤 [다시 시도]로 목록을 다시 부른다", async () => {
    answer = () => ({ items: [], total: 0, page: 1, pageSize: 20 });
    render(<ModeratorPostsPage />, "/moderator/posts");
    expect((await screen.findByRole("alert")).textContent).toContain(LIMITED);
    limited = false;
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.queryByText(LIMITED)).toBeNull();
  });
  it("금칙어: 못 불러온 동안에는 저장할 수 없다(기존 목록을 덮어쓰지 않게)", async () => {
    render(<ModeratorBannedWordsPage />, "/moderator/banned-words");
    expect((await screen.findByRole("alert")).textContent).toContain(LIMITED);
    expect((screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
