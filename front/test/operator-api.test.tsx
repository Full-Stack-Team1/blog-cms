// @vitest-environment jsdom
// 운영자 [API 관리]: 메뉴 위치, 필수 CRUD 묶음이 맨 위, 검색·메서드 거르기.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { ApiListPage } from "../src/screens/operator/api";
import { OPERATOR_NAV, activeHref } from "../src/screens/operator/navigation";
import { findApis, toApiRows, type ApiDoc } from "../src/utils/api-docs";

const doc = JSON.parse(readFileSync("public/openapi.json", "utf8")) as ApiDoc;
const rows = toApiRows(doc);
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(doc)))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("운영자 API 관리", () => {
  it("메뉴는 '사이트 관리' 아래 사이트 정보 · API 관리다", () => {
    const group = OPERATOR_NAV.find((e) => e.label === "사이트 관리");
    expect(group && "items" in group && group.items.map((i) => i.label)).toEqual(["사이트 정보", "API 관리"]);
    expect(activeHref("/moderator/api")).toBe("/moderator/api");
  });

  it("맨 위 묶음은 필수 게시글 CRUD이고 만들기·읽기·고치기·지우기가 모두 있다", async () => {
    render(<ApiListPage />);
    const first = (await screen.findAllByRole("region"))[0];
    expect(first.getAttribute("aria-label")).toBe("필수 · 게시글 CRUD REST API");
    for (const word of ["Create", "Read", "Update", "Delete"]) expect(first.textContent).toContain(word);
    expect(screen.getAllByRole("listitem")).toHaveLength(rows.length);
  });

  it("검색은 주소·기능을 함께 찾고, 메서드로 거를 수 있다", async () => {
    render(<ApiListPage />);
    fireEvent.change(await screen.findByLabelText("API 검색"), { target: { value: "댓글 신고" } });
    expect(screen.getAllByRole("listitem").some((li) => li.textContent?.includes("/api/reports"))).toBe(true);
    fireEvent.change(screen.getByLabelText("API 검색"), { target: { value: "posts" } });
    fireEvent.click(within(screen.getByRole("group", { name: "메서드" })).getByRole("button", { name: /^PATCH/ }));
    const shown = screen.getAllByRole("listitem");
    expect(shown).toHaveLength(findApis(rows, "posts", "PATCH").length);
    expect(shown.every((li) => li.textContent?.startsWith("PATCH"))).toBe(true);
    fireEvent.change(screen.getByLabelText("API 검색"), { target: { value: "없는기능" } });
    expect(screen.getByText("찾는 API가 없어요.")).toBeTruthy();
  });
});
