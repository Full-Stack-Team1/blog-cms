// @vitest-environment jsdom
// #433: 블로그 홈 영역은 운영자가 정한 순서의 상자로 놓이고(숨긴 영역은 빠짐), 숨긴 주제는 주제 목록에서 빠지며,
// blog's issue 목록·글·댓글(허용된 글만)이 보인다. 로컬 로그인 모드(서버 없음)로 그린다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { render } from "./render";
import BlogApp from "../src/screens/blog";
import { DEFAULT_LAYOUT, type HomeLayout, saveHomeLayout, shownTopicColumns, useHomeLayout } from "../src/utils/home-layout";
import { saveHomePicks } from "../src/utils/home-picks";
import { FEATURED, FOCUS } from "../src/dummy/blog";
import { parseBlogPath, blogHref } from "../src/utils/blog-routes";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
const asPut = (l: HomeLayout) => ({ sections: l.sections, topics: l.topics.map((t) => ({ ...t, was: t.name })) });
const START = { featured: FEATURED.slice(), focus: structuredClone(FOCUS) };
afterEach(async () => {
  cleanup();
  await saveHomeLayout(asPut(DEFAULT_LAYOUT));
  FEATURED.splice(0, FEATURED.length, ...START.featured);
  FOCUS.splice(0, FOCUS.length, ...structuredClone(START.focus));
});

const boxes = (c: HTMLElement) => [...c.querySelectorAll(".bp-left > .bp-box")].map((b) => b.getAttribute("data-section"));

describe("블로그 홈 배치", () => {
  it("기본: 핫토픽 띠가 맨 위(화면 너비), 왼쪽 상자는 인기글 → 이웃새글 → FOCUS", () => {
    const { container } = render(<BlogApp slug={[]} category={null} />);
    expect(container.querySelector(".bp-page > .bp-band")).toBeTruthy();
    expect(boxes(container)).toEqual(["popular", "neighbor", "focus"]);
  });

  it("운영자가 바꾼 순서대로 상자가 놓이고, 숨긴 영역은 없고, 핫토픽이 맨 위가 아니면 왼쪽 칸 상자가 된다", async () => {
    await act(() => saveHomeLayout({
      sections: [{ key: "neighbor", visible: true }, { key: "hot", visible: true }, { key: "popular", visible: false }, { key: "focus", visible: true }],
      topics: asPut(DEFAULT_LAYOUT).topics,
    }));
    const { container } = render(<BlogApp slug={[]} category={null} />);
    expect(boxes(container)).toEqual(["neighbor", "hot", "focus"]);
    expect(container.querySelector(".bp-page > .bp-band")).toBeNull();
    expect(container.querySelector(".bp-box .bp-band.is-inline")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "인기글" })).toBeNull();
  });

  it("숨긴 주제는 주제 목록(주제별 보기 칩·글쓰기 고르기)에서 빠지고, 묶음(열) 넷은 그대로", () => {
    const cols = shownTopicColumns({ ...DEFAULT_LAYOUT, topics: DEFAULT_LAYOUT.topics.map((t) => ({ ...t, hidden: t.name === "맛집" || t.name === "영화" })) });
    expect(cols).toHaveLength(4);
    expect(cols.flat()).not.toContain("맛집");
    expect(cols.flat()).not.toContain("영화");
    expect(cols.flat()).toHaveLength(30);
  });

  it("운영자가 더하고 이름을 바꾼 주제가 주제 목록(글쓰기 고르기·주제별 보기)에 그대로 보인다", async () => {
    const topics = asPut(DEFAULT_LAYOUT).topics.map((t) => (t.name === "맛집" ? { ...t, name: "맛집·카페" } : t));
    await act(() => saveHomeLayout({ sections: DEFAULT_LAYOUT.sections, topics: [...topics, { name: "AI", group: 4, hidden: false, was: null }] }));
    const cols = shownTopicColumns(renderHook(() => useHomeLayout()).result.current);
    expect(cols[2]).toContain("맛집·카페");
    expect(cols[2]).not.toContain("맛집");
    expect(cols[3].at(-1)).toBe("AI");
  });

  it("보일 글이 없는 영역은 상자째 빠진다(오늘의 블로그·FOCUS를 비우면 핫토픽만 남은 띠, FOCUS 상자 없음)", async () => {
    await act(() => saveHomePicks({ featured: [], collections: [] }));
    const { container } = render(<BlogApp slug={[]} category={null} />);
    expect(container.querySelector(".bp-featured")).toBeNull();
    expect(container.querySelector('.bp-box[data-section="focus"]')?.childElementCount).toBe(0);
  });

  it("운영자가 고른 오늘의 블로그·FOCUS 묶음이 홈에 보인다", async () => {
    await act(() => saveHomePicks({
      featured: [{ id: "s1", title: "", authorName: null, open: true }],
      collections: [{ kind: "focus", title: "운영자 추천", lead: "골라 봤어요.", posts: [{ id: "h1", title: "", authorName: null, open: true }] }],
    }));
    render(<BlogApp slug={[]} category={null} />);
    expect(screen.getByRole("region", { name: "운영자 추천" }).textContent).toContain("골라 봤어요.");
    expect(screen.getByRole("region", { name: "오늘의 블로그" })).toBeTruthy();
  });
});

describe("blog's issue", () => {
  it("주소: /blog/issue는 목록, /blog/issue/:id는 글", () => {
    expect(parseBlogPath(["issue"])).toEqual({ screen: "issue", id: null });
    expect(parseBlogPath(["issue", "abc"])).toEqual({ screen: "issue", id: "abc" });
    expect(blogHref.issue("abc")).toBe("/blog/issue/abc");
  });

  it("블로그 홈 맨 위에 최신 소식 한 줄이 있다", async () => {
    render(<BlogApp slug={[]} category={null} />);
    expect((await screen.findByRole("link", { name: /blog's issue.*게시판을 열었어요/ })).getAttribute("href")).toBe("/blog/issue/issue-2");
  });

  it("위 메뉴 '이달의 블로그' 옆에 있고, 목록은 새 글부터 '운영자'로 보인다", async () => {
    render(<BlogApp slug={["issue"]} category={null} />, "/blog/issue");
    const tab = screen.getByRole("link", { name: "blog's issue" });
    expect(tab.getAttribute("aria-current")).toBe("page");
    const titles = await screen.findAllByRole("link", { name: /예약 발행을 시작했어요|게시판을 열었어요/ });
    expect(titles[0].textContent).toContain("blog's issue 게시판을 열었어요");
    expect(titles[1].textContent).toContain("댓글 막음");
  });

  it("댓글을 허용한 글에는 댓글을 달 수 있고, 막은 글에는 입력칸 대신 안내가 나온다", async () => {
    render(<BlogApp slug={["issue", "issue-2"]} category={null} />, "/blog/issue/issue-2");
    fireEvent.change(await screen.findByLabelText("댓글 입력"), { target: { value: "반가워요" } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    await waitFor(() => expect(screen.getByText("반가워요")).toBeTruthy());
    expect(screen.getByRole("heading", { name: "댓글 1" })).toBeTruthy();
    cleanup();
    render(<BlogApp slug={["issue", "issue-1"]} category={null} />, "/blog/issue/issue-1");
    expect(await screen.findByText("이 글은 댓글을 받지 않아요.")).toBeTruthy();
    expect(screen.queryByLabelText("댓글 입력")).toBeNull();
  });
});
