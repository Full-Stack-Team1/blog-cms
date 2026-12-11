// @vitest-environment jsdom
// 스팸 필터 화면 연결(#398, button_action.md 8-13·8-15): 쉼표 칸을 목록으로 나누고, 네 칸을 PUT으로 통째로 저장하며,
// 서버가 막으면 그 칸의 문구를 돌려준다. 차단된 글목록은 GET /api/blog/blocked?page=.
import { afterEach, describe, expect, it, vi } from "vitest";
// 서버 모드로 본다(vitest는 DEV라 그냥 두면 로컬 로그인 모드).
vi.mock("../src/utils/local-auth", () => ({ usesLocalAuth: () => false }));
import { joinList, loadBlockedComments, loadSpamFilters, saveSpamFilters, splitList } from "../src/utils/spam-filters";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

describe("스팸 필터", () => {
  it("쉼표 칸: 앞뒤 공백·빈 값·같은 값(대소문자 무시)을 뺀다", () => {
    expect(splitList(" 광고, 도박,, 광고 ,AD, ad ")).toEqual(["광고", "도박", "AD"]);
    expect(splitList("")).toEqual([]);
    expect(joinList(["a", "b"])).toBe("a, b");
  });

  it("네 칸을 읽고 PUT으로 통째로 저장한다", async () => {
    const saved = { ip: ["1.2.3.4"], site: [], body: ["광고"], name: ["spammer"] };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => reply(200, { data: init?.body ? JSON.parse(String(init.body)) : saved }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await loadSpamFilters()).toEqual(saved);
    expect(await saveSpamFilters({ ...saved, body: ["광고", "도박"] })).toBeNull();
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/blog/spam-filters");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ ip: ["1.2.3.4"], site: [], body: ["광고", "도박"], name: ["spammer"] });
  });

  it("서버가 막으면 그 칸의 문구", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(400, { error: "입력값을 확인해 주세요.", fields: [{ path: "ip.0", message: "IP 주소 형식이 아니에요." }] })));
    expect(await saveSpamFilters({ ip: ["x"], site: [], body: [], name: [] })).toBe("IP 주소 형식이 아니에요.");
  });

  it("차단된 글목록은 쪽 번호로 읽는다", async () => {
    const page = { items: [], total: 0, page: 2, pageSize: 20 };
    const fetchMock = vi.fn(async (_url: string) => reply(200, { data: page }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await loadBlockedComments(2)).toEqual({ ok: true, data: page });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/blog/blocked?page=2");
  });
});
