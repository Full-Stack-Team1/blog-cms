// @vitest-environment jsdom
// 운영자 글 관리(/moderator/posts): 검수 탭 없이 공개 범위·운영자가 숨긴 글 탭, 숨기기는 한 번 더 묻고 숨긴 글 탭으로 옮겨진다.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import ModeratorPostsPage from "../src/screens/operator/console/web/app/moderator/posts/page";
import { OPERATOR_NAV } from "../src/screens/operator/navigation";
import { POSTS } from "../src/dummy/blog";

afterEach(cleanup);

describe("글 관리", () => {
  it("탭은 전체·공개·이웃공개·비공개·운영자가 숨긴 글, 검수·광고는 없다", async () => {
    render(<ModeratorPostsPage />, "/moderator/posts");
    for (const name of ["전체", "공개", "이웃공개", "비공개", "운영자가 숨긴 글"]) expect(screen.getByRole("tab", { name })).toBeTruthy();
    expect(screen.queryByText(/검수/)).toBeNull();
    expect(screen.queryByText(/광고/)).toBeNull();
    expect(await screen.findByRole("list", { name: "글 목록" })).toBeTruthy();
  });

  it("숨기기는 한 번 더 묻고, 숨긴 글은 '운영자가 숨김'으로 바뀐다", async () => {
    const first = [...POSTS].sort((a, b) => b.at.localeCompare(a.at))[0];
    render(<ModeratorPostsPage />, "/moderator/posts");
    const list = await screen.findByRole("list", { name: "글 목록" });
    const row = within(list).getByText(first.title).closest("li") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "숨기기" }));
    expect(within(row).getByText(/작성자는 다시 공개할 수 없어요/)).toBeTruthy();
    fireEvent.click(within(row).getAllByRole("button", { name: "숨기기" })[0]);
    expect(await within(row).findByText("운영자가 숨김")).toBeTruthy();
    expect(within(row).getByRole("button", { name: "숨김 풀기" })).toBeTruthy();
  });

  it("메뉴에 검수 큐가 없고 신고는 콘텐츠 묶음에 있다", () => {
    const groups = OPERATOR_NAV.filter((e): e is { label: string; items: { href: string; label: string }[] } => "items" in e);
    const all = groups.flatMap((g) => g.items);
    expect(all.some((i) => i.label === "검수 큐")).toBe(false);
    expect(groups.find((g) => g.label === "콘텐츠")?.items.some((i) => i.href === "/moderator/reports")).toBe(true);
    expect(groups.find((g) => g.label === "사용자 관리")?.items.some((i) => i.href === "/moderator/reports")).toBe(false);
  });
});
