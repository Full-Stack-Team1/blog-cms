// @vitest-environment jsdom
// ☰ 블로그 메뉴: 항목과 순서, 누르면 메뉴를 닫고 그 주소로 가는지, 작성 중 취소, 현재 페이지 표시를 검사한다.
// (사용자 2026-11-21: 마이페이지 → "내 블로그"(내 블로그로 이동). 옛 다이어리·여행 항목은 없다.)
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import NavigationDrawer from "../src/components/navigation-drawer";

afterEach(cleanup);

const drawer = (extra: Partial<Parameters<typeof NavigationDrawer>[0]> = {}) => {
  const navigate = vi.fn(), close = vi.fn();
  render(<NavigationDrawer open onClose={close} navigate={navigate} {...extra} />);
  return { navigate, close };
};

it("맨 위 '다이어리' 묶음은 홈 화면·내 블로그·검색·기록 분석·북마크·휴지통·설정 순서이고, '일기 관리'에는 새 글 쓰기만 있다", () => {
  drawer();
  const [main, write] = screen.getAllByRole("group");
  expect(main.getAttribute("aria-label")).toBe("다이어리");
  expect(within(main).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["홈 화면", "내 블로그", "검색", "기록 분석", "북마크", "휴지통", "설정"]);
  expect(within(write).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["새 글 쓰기"]);
});

it("마이페이지 · 캘린더 · 로그 북 · 내 장소 · 여행 항목은 메뉴에 없다", () => {
  drawer();
  for (const name of ["마이페이지", "캘린더", "로그 북", "내 장소", "지도·장소", "일정·시간표", "체크리스트", "지출·정산", "여행 발자취", "동작 기록"])
    expect(screen.queryByRole("button", { name: new RegExp(name) })).toBeNull();
  expect(screen.queryByLabelText("일기 선택")).toBeNull();
});

it.each([["홈 화면", "/blog"], ["내 블로그", "/blog/me"], ["검색", "/blog/explore"], ["기록 분석", "/blog/me/stats"], ["북마크", "/blog/bookmarks"], ["휴지통", "/blog/manage/posts/trash"], ["설정", "/blog/me/settings"], ["새 글 쓰기", "/blog/write"]])(
  "'%s'을 누르면 메뉴를 닫고 %s 로 간다", async (name, href) => {
    const { navigate, close } = drawer();
    fireEvent.click(screen.getByRole("button", { name }));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(href));
    expect(close).toHaveBeenCalledTimes(1);
  });

it("작성 중 내용이 있어 이동을 취소하면 이동하지 않고 메뉴도 그대로다", async () => {
  const { navigate, close } = drawer({ beforeLeave: () => false });
  fireEvent.click(screen.getByRole("button", { name: "내 블로그" }));
  await new Promise((r) => setTimeout(r));
  expect(navigate).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

it("현재 페이지 항목은 현재 페이지로 표시된다", () => {
  drawer({ current: "myBlog" });
  expect(screen.getByRole("button", { name: "내 블로그" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("button", { name: "홈 화면" }).getAttribute("aria-current")).toBeNull();
});

it("Esc를 누르면 메뉴를 닫는다", () => {
  const { close } = drawer();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
});
