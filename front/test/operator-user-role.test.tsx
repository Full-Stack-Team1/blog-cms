// @vitest-environment jsdom
// 운영자 화면 사용자 상세의 [권한부여] (명세 (2)-선택1 "사용자 권한 변경", #455 → #477): 창에서 운영자·매니저·일반 중 하나를 고르고 [확인].
// [취소]는 그대로, 서버가 막으면(마지막 운영자·내 권한 해제) 창 안에 서버 문장을 보인다. 서버 모드는 PATCH /api/admin/users/:id { role }.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { render } from "./render";
import ModeratorUserDetailPage from "../src/screens/operator/console/web/app/moderator/users/[id]/page";

const local = vi.hoisted(() => ({ on: true }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => local.on }));
vi.mock("@/utils/operator", async (importOriginal) => ({ ...(await importOriginal<object>()), staffLevel: () => "admin", operatorId: () => "me" }));

afterEach(() => {
  cleanup();
  local.on = true;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const draw = (id: string) => render(<Routes><Route path="/moderator/users/:id" element={<ModeratorUserDetailPage />} /></Routes>, `/moderator/users/${id}`);
const levelRow = () => within(screen.getByRole("region", { name: "사용자 정보", hidden: true })).getByText("권한").nextElementSibling?.textContent;
const openRole = async () => fireEvent.click(await screen.findByRole("button", { name: "권한부여" }));
const pick = (name: string) => fireEvent.click(within(screen.getByRole("radiogroup", { name: "권한" })).getByRole("radio", { name: new RegExp(`^${name}`) }));

describe("권한부여 (로컬 모드)", () => {
  it("[취소]하면 그대로, 매니저를 고르고 [확인]하면 매니저가 된다", async () => {
    draw("seoyeon");
    await openRole();
    pick("매니저");
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(levelRow()).toBe("일반");
    await openRole();
    pick("매니저");
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    await vi.waitFor(() => expect(levelRow()).toBe("매니저"));
  });

  it("지금 권한과 같으면 [확인]이 꺼져 있다", async () => {
    draw("seoyeon"); // 앞 테스트에서 매니저가 됐다
    await openRole();
    expect((screen.getByRole("button", { name: "확인" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("권한부여 (서버)", () => {
  const user = { id: "6a1b2c3d-0000-4000-8000-000000000001", loginId: "writer", nickname: "글쓴이", email: "w@example.com", role: "admin", staff: "admin", sanction: null, createdAt: "2026-12-01T00:00:00.000Z" };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("PATCH /api/admin/users/:id { role }을 보내고, 서버가 막으면 서버 문장을 보인다", async () => {
    local.on = false;
    const fetch = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return json(409, { error: "관리자가 한 명뿐이라 해제할 수 없어요.", code: "LAST_ADMIN" });
      if (String(input).startsWith("/api/admin/notes")) return json(200, { data: [] });
      return json(200, { data: user });
    });
    vi.stubGlobal("fetch", fetch);
    draw(user.id);
    await openRole();
    pick("일반");
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect((await screen.findByRole("alert")).textContent).toBe("관리자가 한 명뿐이라 해제할 수 없어요.");
    const patch = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(patch[0]).toBe(`/api/admin/users/${user.id}`);
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ role: "user" });
    expect(levelRow()).toBe("운영자");
  });

  it("성공하면 서버가 돌려준 권한으로 바뀐다", async () => {
    local.on = false;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return json(200, { data: { ...user, role: "user", staff: "manager" } });
      if (String(input).startsWith("/api/admin/notes")) return json(200, { data: [] });
      return json(200, { data: user });
    }));
    draw(user.id);
    await openRole();
    pick("매니저");
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    await vi.waitFor(() => expect(levelRow()).toBe("매니저"));
  });
});
