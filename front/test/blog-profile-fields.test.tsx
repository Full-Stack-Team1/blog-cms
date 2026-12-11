// @vitest-environment jsdom
// 블로그 정보 새 칸 화면 연결(#410, button_action.md 8-5·8-6): 서버 칸을 사용자 정보로 옮기고, 블로그 홈은 그 값으로
// 이웃 수·소개(공개 전화번호)·숨긴 영역·기본 보기·카테고리 표시를 그린다. 홈편집 저장은 서버 칸 문구를 돌려준다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { USERS } from "../src/dummy/blog";
import { loadProfile, saveMyProfile } from "../src/utils/server-data";
import BlogApp from "../src/screens/blog";

const layout = vi.hoisted(() => ({ phone: true }));
vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => layout.phone }));
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const hana = { ...USERS.hana };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); USERS.hana = { ...hana }; layout.phone = true; });

describe("블로그 정보 새 칸", () => {
  it("GET /api/blogs/:id의 전화번호·영역·기본 보기·이웃 수·카테고리 표시를 사용자 정보로 옮긴다", async () => {
    const data = {
      userId: "u-fields", title: "칸 블로그", nickname: "칸", intro: "", image: null, cover: null, icon: null, favicon: null,
      phone: "010-1234-5678", sections: [{ key: "intro", visible: true }, { key: "popular", visible: false }], defaultView: "list",
      neighborCount: 3, categoryDisplay: { nameLength: 5, showCount: false },
    };
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, { data })));
    await loadProfile("u-fields");
    expect(USERS["u-fields"]).toMatchObject({
      phone: "010-1234-5678", sections: { intro: true, popular: false }, defaultView: "list",
      neighborCount: 3, categoryDisplay: { nameLength: 5, showCount: false },
    });
    delete USERS["u-fields"];
  });

  it("홈편집 저장은 새 칸을 같은 PATCH /api/blog로 보내고, 막히면 그 칸의 문구", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => init?.method === "PATCH"
      ? reply(400, { error: "입력값을 확인해 주세요.", fields: [{ path: "phone", message: "전화번호 형식이 맞지 않아요." }] })
      : reply(200, { data: {}, revision: 4 }));
    vi.stubGlobal("fetch", fetchMock);
    const err = await saveMyProfile({ title: "t", phone: "12", phoneConsent: true, phonePublic: true, sections: [{ key: "intro", visible: false }], defaultView: "grid" });
    expect(err).toBe("전화번호 형식이 맞지 않아요.");
    const [, init] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(init?.body))).toMatchObject({ phone: "12", phoneConsent: true, phonePublic: true, defaultView: "grid" });
    expect(new Headers(init?.headers).get("If-Match")).toBe("4");
  });

  it("블로그 홈: 이웃 수·공개 전화번호를 보이고, 숨긴 인기글은 그리지 않으며, 기본 보기로 연다", () => {
    USERS.hana = { ...hana, phone: "010-0000-1111", sections: { intro: true, popular: false }, defaultView: "list", neighborCount: 7 };
    render(<BlogApp slug={["u", "hana"]} category={null} />);
    expect(screen.getByText("7명의 이웃")).toBeTruthy();
    expect(screen.getByRole("region", { name: "소개" }).textContent).toContain("010-0000-1111");
    expect(screen.queryByRole("region", { name: "인기글" })).toBeNull();
    expect(document.querySelectorAll(".bl-card")).toHaveLength(0);
  });

  it("소개를 숨기면 소개 영역이 없다", () => {
    USERS.hana = { ...hana, phone: null, sections: { intro: false, popular: false } };
    render(<BlogApp slug={["u", "hana"]} category={null} />);
    expect(screen.queryByRole("region", { name: "소개" })).toBeNull();
  });

  it("카테고리 창: 이름을 정한 글자 수까지 자르고, 글 수를 숨길 수 있다", () => {
    USERS.hana = { ...hana, categoryDisplay: { nameLength: 2, showCount: false } };
    render(<BlogApp slug={["u", "hana"]} category={null} />);
    fireEvent.click(screen.getAllByRole("button", { name: "카테고리" })[0]);
    const dialog = screen.getByRole("dialog", { name: "카테고리" });
    expect(dialog.querySelector('[title="국내여행"]')?.textContent).toBe("국내");
    expect(dialog.textContent).not.toMatch(/\d/);
  });

  it("넓은 화면 사이드바도 카테고리 설정(글자 수·글 수)과 이웃 수를 따른다", () => {
    layout.phone = false;
    USERS.hana = { ...hana, neighborCount: 4, categoryDisplay: { nameLength: 2, showCount: false } };
    render(<BlogApp slug={["u", "hana"]} category={null} />);
    const side = screen.getByRole("complementary", { name: "블로그 사이드바" });
    expect(side.textContent).toContain("4명의 이웃");
    const nav = screen.getByRole("navigation", { name: "분류" });
    expect(nav.querySelector('[title="국내여행"]')?.textContent).toBe("국내");
    expect(nav.textContent).not.toMatch(/\d/);
  });
});
