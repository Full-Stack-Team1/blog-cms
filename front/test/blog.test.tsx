// @vitest-environment jsdom
// 블로그 화면(더미 데이터): 글마다 공개/비공개 규칙(사용자 2026-11-20 — 남에게는 공개 글만, 내 블로그엔 전부),
// 주소 해석, 피드·댓글·보기 방식·⋯ 메뉴가 화면 안에서 동작하는지 검사한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { ME, POSTS } from "../src/dummy/blog";
import { blogPosts, canRead, feedItems, relTime } from "../src/utils/blog-view";
import { blogHref, parseBlogPath } from "../src/utils/blog-routes";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => true }));
afterEach(cleanup);

describe("공개/비공개 규칙", () => {
  it("내 블로그는 비공개 글까지 모두 보이고, 남이 보면 공개 글만 보인다", () => {
    const mine = POSTS.filter((p) => p.userId === ME);
    expect(blogPosts(ME, ME)).toHaveLength(mine.length);
    const seenByOthers = blogPosts(ME, "hana");
    expect(seenByOthers).toHaveLength(mine.filter((p) => p.visibility === "public").length);
    expect(seenByOthers.every((p) => p.visibility === "public")).toBe(true);
  });

  it("글이 모두 비공개면 남에게는 목록이 비어 있다", () => {
    const posts = POSTS.map((p) => (p.userId === ME ? { ...p, visibility: "private" as const } : p));
    expect(blogPosts(ME, "hana", null, posts)).toEqual([]);
    expect(blogPosts(ME, ME, null, posts).length).toBeGreaterThan(0);
  });

  it("비공개 글은 주소로 열어도 작성자만 읽을 수 있다", () => {
    const hidden = POSTS.find((p) => p.userId === "hana" && p.visibility === "private");
    expect(canRead(hidden, ME)).toBe(false);
    expect(canRead(hidden, "hana")).toBe(true);
    expect(canRead(undefined, ME)).toBe(false);
  });

  it("피드에는 남의 공개 글만, 이웃이 아닌 블로그 글은 추천으로 나온다", () => {
    const items = feedItems(ME);
    expect(items.every(({ post }) => post.userId !== ME && post.visibility === "public")).toBe(true);
    expect(items.find(({ post }) => post.userId === "seoyeon")?.recommended).toBe(true);
    expect(items.find(({ post }) => post.userId === "hana")?.recommended).toBe(false);
  });

  it("카테고리를 고르면 그 카테고리 글만 남는다", () => {
    expect(blogPosts(ME, ME, "여행").every((p) => p.category === "여행")).toBe(true);
  });
});

describe("주소와 시간", () => {
  it("주소를 화면으로 바꾸고, 모르는 주소는 홈 피드로 보낸다", () => {
    expect(parseBlogPath([])).toEqual({ screen: "feed" });
    expect(parseBlogPath(["me"], "여행")).toEqual({ screen: "blog", owner: ME, category: "여행" });
    expect(parseBlogPath(["u", "hana"])).toEqual({ screen: "blog", owner: "hana", category: null });
    expect(parseBlogPath(["p", "m1"])).toEqual({ screen: "post", id: "m1" });
    expect(parseBlogPath(["me", "stats"])).toEqual({ screen: "stats" });
    expect(parseBlogPath(["me", "nope"])).toEqual({ screen: "feed" });
    expect(parseBlogPath(["monthly"])).toEqual({ screen: "monthly" });
    expect(blogHref.blog(ME, "일상")).toBe("/blog/me?category=%EC%9D%BC%EC%83%81");
  });

  it("1분 안은 '방금 전', 하루 안은 분·시간, 그 뒤는 날짜", () => {
    const now = new Date("2026-11-20T12:00:00+09:00").getTime();
    expect(relTime("2026-11-20T11:59:30+09:00", now)).toBe("방금 전");
    expect(relTime("2026-11-20T11:15:00+09:00", now)).toBe("45분 전");
    expect(relTime("2026-11-20T02:00:00+09:00", now)).toBe("10시간 전");
    expect(relTime("2026-11-17T09:00:00+09:00", now)).toBe("2026. 11. 17.");
  });
});

describe("휴대폰 화면", () => {
  it("피드에서 💬 를 누르면 댓글 창이 열리고, 쓴 댓글이 목록과 개수에 바로 반영된다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const card = screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" });
    fireEvent.click(within(card).getByRole("button", { name: /^댓글/ }));
    const sheet = screen.getByRole("dialog", { name: "댓글" });
    expect((within(sheet).getByRole("button", { name: "등록" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(sheet).getByLabelText("댓글 입력"), { target: { value: "맛있어 보여요" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "등록" }));
    expect(sheet.textContent).toContain("맛있어 보여요");
    expect(within(sheet).getByRole("heading").textContent).toBe("댓글 2");
  });

  it("⋯ 의 '이 추천 더 보지 않기'는 그 글을 피드에서 뺀다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const card = screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" });
    fireEvent.click(within(card).getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "이 추천 더 보지 않기" }));
    expect(screen.queryByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).toBeNull();
  });

  it("내 글에도 ⋯ 가 있어 수정하기·삭제하기가 나온다(글 페이지·내 블로그 카드)", () => {
    const mine = POSTS.find((p) => p.userId === ME)!;
    render(<BlogApp slug={["p", mine.id]} category={null} />, `/blog/p/${mine.id}`);
    fireEvent.click(screen.getAllByRole("button", { name: "더보기" })[0]);
    expect(screen.getByRole("button", { name: "수정하기" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "삭제하기" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "신고하기" })).toBeNull();
    cleanup();
    render(<BlogApp slug={["me"]} category={null} />, "/blog/me");
    const card = document.querySelector(".bl-card") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "더보기" }));
    expect(screen.getByRole("button", { name: "수정하기" })).toBeTruthy();
  });

  it("내 블로그는 비공개 글도 보이고, 보기 방식 3개(그리드·목록·카드)로 바뀐다", () => {
    render(<BlogApp slug={["me"]} category={null} me="테스트" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("테스트님의 블로그");
    expect(document.querySelectorAll(".bl-card")).toHaveLength(POSTS.filter((p) => p.userId === ME).length);
    fireEvent.click(screen.getByRole("radio", { name: "그리드형" }));
    expect(document.querySelectorAll(".bl-grid li")).toHaveLength(POSTS.filter((p) => p.userId === ME).length);
    fireEvent.click(screen.getByRole("radio", { name: "목록형" }));
    expect(document.querySelector(".bl-rows")).toBeTruthy();
  });

  it("남의 블로그는 공개 글만 보이고 [이웃추가]가 있다", () => {
    render(<BlogApp slug={["u", "hana"]} category={null} />);
    expect(document.querySelectorAll(".bl-card")).toHaveLength(POSTS.filter((p) => p.userId === "hana" && p.visibility === "public").length);
    expect(screen.getByRole("button", { name: /이웃/ })).toBeTruthy();
  });

  it("☰ 는 카테고리 창을, '전체글 ⌄'는 버튼 바로 아래 목록을 열고, 글 수를 보여 준다", () => {
    render(<BlogApp slug={["me"]} category={null} />);
    fireEvent.click(screen.getAllByRole("button", { name: "카테고리" })[0]);
    expect(screen.getByRole("dialog", { name: "카테고리" }).textContent).toContain("전체글");
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    const button = screen.getByRole("button", { name: /전체글/ });
    fireEvent.click(button);
    expect(screen.queryByRole("dialog", { name: "카테고리" })).toBeNull();
    const list = screen.getByRole("navigation", { name: "카테고리 목록" });
    expect(list.parentElement).toBe(button.parentElement);
    expect(list.textContent).toContain(`전체글${POSTS.filter((p) => p.userId === ME).length}`);
    expect(list.textContent).not.toContain("태그");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "카테고리 목록" })).toBeNull();
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("navigation", { name: "카테고리 목록" })).toBeNull();
  });

  it("휴대폰에서도 로고 ⌄ 메뉴로 이달의 블로그 화면에 갈 수 있다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(screen.getByRole("button", { name: /registro/ }));
    expect(screen.getByRole("menuitem", { name: "이달의 블로그" }).getAttribute("href")).toBe("/blog/monthly");
  });

  it("휴대폰 피드 위에도 테마 · 로그아웃 · ☰ 가 있고 ☰ 는 다이어리 전체 메뉴를 연다", async () => {
    render(<BlogApp slug={[]} category={null} />);
    expect(screen.getByRole("button", { name: "로그아웃" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "메뉴" }));
    expect((await screen.findByRole("navigation", { name: "메뉴" })).textContent).toContain("다이어리 홈");
  });

  it("남의 비공개 글 주소는 열리지 않는다", () => {
    const hidden = POSTS.find((p) => p.userId === "hana" && p.visibility === "private")!;
    render(<BlogApp slug={["p", hidden.id]} category={null} />);
    expect(screen.getByText("글이 없거나 비공개 글이에요.")).toBeTruthy();
  });
});
