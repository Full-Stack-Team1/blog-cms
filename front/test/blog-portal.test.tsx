// @vitest-environment jsdom
// 넓은 화면 블로그 첫 화면(/blog): 네이버 블로그 홈 배치(위 막대 · 핫토픽 · 이웃새글 줄 목록 · 오른쪽 내 카드)에
// 티스토리에만 있는 칸(인기글 · FOCUS · 조회수/방문자 · 추천 블로거)이 있고, 개인 블로그 사이드바는 나오지 않는지 검사한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { ME, MONTHLY_BLOGS, MY_NEIGHBORS, POSTS } from "../src/dummy/blog";
import { feedItems } from "../src/utils/blog-view";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);

describe("넓은 화면 블로그 첫 화면", () => {
  it("위 막대(검색 · 블로그 홈 메뉴)가 있고 개인 블로그 사이드바는 없다", () => {
    render(<BlogApp slug={[]} category={null} me="테스트" />);
    expect(screen.getByRole("search")).toBeTruthy();
    expect(screen.getByRole("link", { name: "블로그 홈" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("complementary", { name: "블로그 사이드바" })).toBeNull();
  });

  it("목록은 휴대폰 피드와 같은 글(이웃 글 + 추천글)을 같은 순서로 보이고, 추천글에는 표시와 [이웃추가]가 있다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const section = screen.getByRole("heading", { name: "이웃새글" }).closest("section")!;
    const rows = within(section).getAllByRole("article");
    const phone = feedItems(ME).slice(0, rows.length);
    expect(rows.map((a) => a.getAttribute("aria-label"))).toEqual(phone.map(({ post }) => post.title));
    const rec = phone.findIndex(({ recommended }) => recommended);
    expect(rows[rec].textContent).toContain("당신을 위한 추천글");
    expect(within(rows[rec]).getByRole("button", { name: "이웃추가" })).toBeTruthy();
    expect(section.querySelector(".bp-row .bp-row-thumb img")).toBeTruthy();
  });

  it("'이웃만'을 고르면 추천글이 빠진다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.change(screen.getByLabelText("이웃 고르기"), { target: { value: "neighbors" } });
    const section = screen.getByRole("heading", { name: "이웃새글" }).closest("section")!;
    expect(section.textContent).not.toContain("당신을 위한 추천글");
  });

  it("위 메뉴 '이달의 블로그'는 /blog/monthly 화면으로 가고, 그 화면은 고른 블로그를 [이웃추가]와 함께 보인다", () => {
    render(<BlogApp slug={[]} category={null} />);
    expect(screen.getByRole("link", { name: "이달의 블로그" }).getAttribute("href")).toBe("/blog/monthly");
    cleanup();
    render(<BlogApp slug={["monthly"]} category={null} />);
    expect(screen.getByRole("link", { name: "이달의 블로그" }).getAttribute("aria-current")).toBe("page");
    expect(document.querySelectorAll(".bm-blog")).toHaveLength(MONTHLY_BLOGS.length);
  });

  it("'서로이웃'을 고르면 서로이웃 글만 남는다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.change(screen.getByLabelText("이웃 고르기"), { target: { value: "mutual" } });
    const mutual = MY_NEIGHBORS.filter((n) => n.mutual).map((n) => n.userId);
    const section = screen.getByRole("heading", { name: "이웃새글" }).closest("section")!;
    const titles = within(section).getAllByRole("article").map((a) => a.getAttribute("aria-label"));
    expect(titles.every((t) => mutual.includes(POSTS.find((p) => p.title === t)!.userId))).toBe(true);
  });

  it("오른쪽 카드에 [내 블로그] [글쓰기], 조회수 · 방문자, 내 소식 탭이 있고 ✕로 소식을 지운다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const side = screen.getByRole("complementary", { name: "내 블로그" });
    expect(within(side).getByRole("link", { name: "내 블로그" }).getAttribute("href")).toBe("/blog/me");
    expect(within(side).getByRole("link", { name: "글쓰기" }).getAttribute("href")).toBe("/blog/write");
    expect(side.textContent).toContain("조회수");
    const before = within(side).getAllByRole("button", { name: "지우기" }).length;
    fireEvent.click(within(side).getAllByRole("button", { name: "지우기" })[0]);
    expect(within(side).queryAllByRole("button", { name: "지우기" })).toHaveLength(before - 1);
  });

  it("티스토리에만 있는 인기글 1~5와 FOCUS 주제 칸이 있다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const popular = screen.getByRole("heading", { name: "인기글" }).closest("section")!;
    expect(within(popular).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("FOCUS")).toBeTruthy();
  });

  it("핫토픽 페이지 번호를 누르면 다른 주제의 사진 카드 3장이 나온다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const hot = screen.getByRole("region", { name: "핫토픽" });
    const first = hot.querySelector("h2")!.textContent;
    fireEvent.click(within(hot).getByRole("tab", { name: "2" }));
    expect(hot.querySelector("h2")!.textContent).not.toBe(first);
    expect(hot.querySelectorAll(".bp-hot-cards li")).toHaveLength(3);
  });

  it("목록의 💬 는 창을 열지 않고 그 글 화면의 댓글 위치(#comments)로 간다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const section = screen.getByRole("heading", { name: "이웃새글" }).closest("section")!;
    const first = within(section).getAllByRole("article")[0];
    const id = POSTS.find((p) => p.title === first.getAttribute("aria-label"))!.id;
    expect(within(first).getByRole("link", { name: /^댓글/ }).getAttribute("href")).toBe(`/blog/p/${id}#comments`);
  });

  it("넓은 글 화면은 본문 아래 #comments 에 댓글이 있고, 💬 를 눌러도 창 대신 그 위치로 내려간다", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<BlogApp slug={["p", "s1"]} category={null} />);
    expect(document.getElementById("comments")?.getAttribute("aria-label")).toBe("댓글");
    fireEvent.click(screen.getByRole("button", { name: /^댓글/ }));
    expect(screen.queryByRole("dialog", { name: "댓글" })).toBeNull();
    expect(scroll).toHaveBeenCalled();
  });

  it("위 막대에 다이어리와 같은 테마 · 로그아웃 · ☰ 가 있고, ☰ 는 다이어리 전체 메뉴를 연다", async () => {
    render(<BlogApp slug={[]} category={null} />);
    expect(screen.getByRole("button", { name: /테마로/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "로그아웃" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "메뉴" }));
    const drawer = await screen.findByRole("navigation", { name: "메뉴" });
    expect(drawer.textContent).toContain("다이어리 홈");
    expect(drawer.closest(".bl")).toBeNull();
  });

  // 사용자 2026-11-20: 세 버튼은 첫 화면처럼 오른쪽 위. 왼쪽 사이드바 안에는 두지 않는다.
  it("개인 블로그 화면에도 같은 세 버튼이 있고, 왼쪽 사이드바가 아닌 오른쪽 위 묶음에 있다", () => {
    const { container } = render(<BlogApp slug={["me"]} category={null} />);
    const side = screen.getByRole("complementary", { name: "블로그 사이드바" });
    expect(within(side).queryByRole("button", { name: "로그아웃" })).toBeNull();
    const tools = container.querySelector(".bl-wide-tools") as HTMLElement;
    expect(within(tools).getByRole("button", { name: "메뉴" })).toBeTruthy();
    expect(within(tools).getByRole("button", { name: "로그아웃" })).toBeTruthy();
    expect(within(tools).getByRole("button", { name: /테마로/ })).toBeTruthy();
  });

  it("내 블로그(/blog/me)는 넓은 화면에서 개인 블로그 사이드바 배치를 그대로 쓴다", () => {
    render(<BlogApp slug={["me"]} category={null} />);
    expect(screen.getByRole("complementary", { name: "블로그 사이드바" })).toBeTruthy();
    expect(screen.queryByRole("search", { name: undefined })?.closest(".bp-top")).toBeFalsy();
  });
});

describe("넓은 화면 신고: 활동 기록은 남고 본문만 막힌다", () => {
  it("댓글을 남긴 글을 신고해도 '내 활동'에 그 댓글이 남고, 눌러 들어가면 '신고한 글이라 볼 수 없어요.'가 나온다", () => {
    const text = "신고 전에 남긴 댓글이에요";
    // Same BlogApp drawn again with another address keeps its state, like moving between /blog pages.
    const { rerender } = render(<BlogApp slug={["p", "s1"]} category={null} />);
    const comments = screen.getByRole("region", { name: "댓글" });
    fireEvent.change(within(comments).getByRole("textbox", { name: "댓글 입력" }), { target: { value: text } });
    fireEvent.click(within(comments).getByRole("button", { name: "등록" }));
    fireEvent.click(screen.getAllByRole("button", { name: "더보기" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "스팸·광고" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    expect(screen.getByText("신고한 글이라 볼 수 없어요.")).toBeTruthy();

    rerender(<BlogApp slug={[]} category={null} />);
    const side = screen.getByRole("complementary", { name: "내 블로그" });
    fireEvent.click(within(side).getByRole("tab", { name: "내 활동" }));
    const row = within(side).getByRole("link", { name: new RegExp(text) });
    expect(row.getAttribute("href")).toBe("/blog/p/s1");
    rerender(<BlogApp slug={["p", "s1"]} category={null} />);
    expect(screen.getByText("신고한 글이라 볼 수 없어요.")).toBeTruthy();
    expect(screen.queryByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).toBeNull();
  });
});
