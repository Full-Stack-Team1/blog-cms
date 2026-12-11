// @vitest-environment jsdom
// 이달의 블로그 운영자 선정(#430, button_action.md 10-2): 이번 달(한국 시각), 줄 이름, 저장은 그 달과 고른 순서의 id로 PUT.
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => false }));
import { loadMonthlyPicks, pickBlogName, saveMonthlyPicks, thisMonthKst } from "../src/utils/admin-monthly";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

describe("이달의 블로그 선정", () => {
  it("이번 달은 한국 시각: 12월 31일 15시(UTC)면 다음 해 1월", () => {
    expect(thisMonthKst(Date.UTC(2026, 11, 31, 14, 59))).toBe("2026-12");
    expect(thisMonthKst(Date.UTC(2026, 11, 31, 15, 0))).toBe("2027-01");
  });

  it("줄 이름은 블로그 이름, 없으면 '<닉네임>님의 블로그'", () => {
    expect(pickBlogName({ userId: "u", nickname: "하나", loginId: "hana", blogTitle: null, postCount: 0 })).toBe("하나님의 블로그");
    expect(pickBlogName({ userId: "u", nickname: "하나", loginId: "hana", blogTitle: "여행 노트", postCount: 0 })).toBe("여행 노트");
  });

  it("읽기는 그 달로 GET, 저장은 { month, userIds }로 PUT, 실패면 서버 문구", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if ((init?.method ?? "GET") === "PUT") return reply(404, { error: "없는 계정이 있어요." });
      return reply(200, { data: { month: "2026-12", picks: [], max: 8 } });
    }));
    expect(await loadMonthlyPicks("2026-12")).toEqual({ ok: true, data: { month: "2026-12", picks: [], max: 8 } });
    expect(await saveMonthlyPicks("2026-12", ["u2", "u1"])).toEqual({ ok: false, error: "없는 계정이 있어요." });
    expect(calls).toEqual([
      { method: "GET", url: "/api/admin/monthly-blogs?month=2026-12", body: undefined },
      { method: "PUT", url: "/api/admin/monthly-blogs", body: { month: "2026-12", userIds: ["u2", "u1"] } },
    ]);
  });
});
