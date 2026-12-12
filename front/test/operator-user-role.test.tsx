// @vitest-environment jsdom
// 운영자 화면 사용자 상세의 역할 바꾸기(명세 (2)-선택1 "사용자 권한 변경", #455): 묻고 나서 바꾸고, 취소하면 그대로,
// 서버가 막으면(마지막 운영자·내 권한 해제) 서버 문장을 보인다. 서버 모드는 PATCH /api/admin/users/:id { role }.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { render } from "./render";
import ModeratorUserDetailPage from "../src/screens/operator/console/web/app/moderator/users/[id]/page";

const local = vi.hoisted(() => ({ on: true }));
vi.mock("@/utils/local-auth", async (importOriginal) => ({ ...(await importOriginal<object>()), usesLocalAuth: () => local.on }));

afterEach(() => {
  cleanup();
  local.on = true;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const draw = (id: string) => render(<Routes><Route path="/moderator/users/:id" element={<ModeratorUserDetailPage />} /></Routes>, `/moderator/users/${id}`);
const roleRow = () => within(screen.getByRole("region", { name: "사용자 정보" })).getByText("역할").nextElementSibling?.textContent;

describe("사용자 역할 바꾸기 (로컬 모드)", () => {
  it("[운영자로 지정]은 묻고 나서 바꾸고, 취소하면 그대로다", async () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    draw("seoyeon");
    fireEvent.click(await screen.findByRole("button", { name: "운영자로 지정" }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(roleRow()).toBe("일반 사용자");
    fireEvent.click(screen.getByRole("button", { name: "운영자로 지정" }));
    expect((await screen.findByRole("status")).textContent).toBe("운영자로 지정했어요.");
    expect(roleRow()).toBe("운영자");
    expect(screen.getByRole("button", { name: "운영자 해제" })).toBeTruthy();
  });

  it("운영자가 한 명뿐이면 해제를 막고 이유를 보인다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    draw("seoyeon"); // 앞 테스트에서 유일한 운영자가 됐다
    fireEvent.click(await screen.findByRole("button", { name: "운영자 해제" }));
    expect((await screen.findByRole("alert")).textContent).toBe("관리자가 한 명뿐이라 해제할 수 없어요.");
    expect(roleRow()).toBe("운영자");
  });
});

describe("사용자 역할 바꾸기 (서버)", () => {
  const user = { id: "6a1b2c3d-0000-4000-8000-000000000001", loginId: "writer", nickname: "글쓴이", email: "w@example.com", role: "admin", createdAt: "2026-12-01T00:00:00.000Z" };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("PATCH /api/admin/users/:id { role }을 보내고, 서버가 막으면 서버 문장을 보인다", async () => {
    local.on = false;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetch = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return json(409, { error: "관리자가 한 명뿐이라 해제할 수 없어요.", code: "LAST_ADMIN" });
      if (String(input).startsWith("/api/admin/notes")) return json(200, { data: [] });
      return json(200, { data: user });
    });
    vi.stubGlobal("fetch", fetch);
    draw(user.id);
    fireEvent.click(await screen.findByRole("button", { name: "운영자 해제" }));
    expect((await screen.findByRole("alert")).textContent).toBe("관리자가 한 명뿐이라 해제할 수 없어요.");
    const patch = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
    expect(patch[0]).toBe(`/api/admin/users/${user.id}`);
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ role: "user" });
    expect(roleRow()).toBe("운영자");
  });

  it("성공하면 서버가 돌려준 역할로 바뀐다", async () => {
    local.on = false;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return json(200, { data: { ...user, role: "user" } });
      if (String(input).startsWith("/api/admin/notes")) return json(200, { data: [] });
      return json(200, { data: user });
    }));
    draw(user.id);
    fireEvent.click(await screen.findByRole("button", { name: "운영자 해제" }));
    expect((await screen.findByRole("status")).textContent).toBe("운영자 권한을 해제했어요.");
    expect(roleRow()).toBe("일반 사용자");
  });
});
