// @vitest-environment jsdom
// 블로그 화면(더미 데이터): 글마다 공개/비공개 규칙(사용자 2026-11-20 — 남에게는 공개 글만, 내 블로그엔 전부),
// 주소 해석, 피드·댓글·보기 방식·⋯ 메뉴가 화면 안에서 동작하는지 검사한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { ME, POSTS } from "../src/dummy/blog";
import { blogPosts, canRead, feedItems, notReported, relTime } from "../src/utils/blog-view";
import { blogHref, parseBlogPath } from "../src/utils/blog-routes";
import { REPORT_DETAIL_MAX, reportProblem } from "../src/utils/blog-report";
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

describe("신고 규칙", () => {
  it("사유가 없거나, 기타인데 내용이 비었거나, 300자를 넘으면 보낼 수 없다", () => {
    expect(reportProblem(null, "")).toBe("신고 사유를 골라 주세요.");
    expect(reportProblem("etc", "   ")).toBe("기타 사유를 적어 주세요.");
    expect(reportProblem("etc", "이유")).toBeNull();
    expect(reportProblem("spam", "")).toBeNull();
    expect(reportProblem("spam", "가".repeat(REPORT_DETAIL_MAX + 1))).not.toBeNull();
  });

  it("신고한 글은 신고한 사람의 목록에서 빠지고, 신고한 댓글 키로는 글이 빠지지 않는다", () => {
    const seoyeon = blogPosts("seoyeon", ME);
    const reported = new Set(["post:s1", "comment:s2"]);
    expect(seoyeon.filter(notReported(reported)).map((p) => p.id)).toEqual(seoyeon.map((p) => p.id).filter((id) => id !== "s1"));
    expect(notReported(reported)(undefined)).toBe(false);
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

  it("⋯ 의 '신고하기'는 사유를 골라야 보낼 수 있고, 보내면 그 글이 피드에서 빠진다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const card = screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" });
    fireEvent.click(within(card).getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    expect(dialog.textContent).toContain("10분 만에 만드는 한 그릇 비빔밥");
    const send = within(dialog).getByRole("button", { name: "신고하기" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("radio", { name: "스팸·광고" }));
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(screen.queryByRole("dialog", { name: "글 신고" })).toBeNull();
    expect(screen.queryByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("아직 연결되지 않았어요 (button_action.md 8-16). 서버에 보내지 않고 현재 탭에서만 이 글을 숨겼어요.");
  });

  it("신고 창은 서버에 보내지 않는 미리보기라고 알리고, 글과 댓글의 결과 차이를 적는다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const post = screen.getByRole("dialog", { name: "글 신고" });
    expect(post.textContent).toContain("신고 기능 미리보기예요. 서버에는 전송되지 않으며, 숨김·가림 상태는 현재 탭에서만 유지되고 새로고침하면 사라져요.");
    expect(post.textContent).toContain("이 글은 내 목록과 검색에서 숨겨요.");
    expect(post.textContent).not.toContain("접수");
    expect(post.textContent).not.toContain("운영 정책");
    fireEvent.click(within(post).getByRole("button", { name: "취소" }));

    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: /^댓글/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글" })).getByRole("button", { name: /댓글 메뉴$/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글 메뉴" })).getByRole("button", { name: "신고하기" }));
    const comment = screen.getByRole("dialog", { name: "댓글 신고" });
    expect(comment.textContent).toContain("이 댓글은 자리는 두고 글자만 가려요.");
    fireEvent.click(within(comment).getByRole("radio", { name: "스팸·광고" }));
    fireEvent.click(within(comment).getByRole("button", { name: "신고하기" }));
    expect(screen.getByRole("status").textContent).toBe("아직 연결되지 않았어요 (button_action.md 8-16). 서버에 보내지 않고 현재 탭에서만 이 댓글 글자를 가렸어요.");
  });

  it("Esc는 맨 위 창 하나만 닫는다: 댓글 ⋮ 메뉴 → 신고 창 → 댓글 창 순서", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: /^댓글/ }));
    const sheet = screen.getByRole("dialog", { name: "댓글" });
    fireEvent.click(within(sheet).getByRole("button", { name: /댓글 메뉴$/ }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "댓글 메뉴" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "댓글" })).toBe(sheet);

    fireEvent.click(within(sheet).getByRole("button", { name: /댓글 메뉴$/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글 메뉴" })).getByRole("button", { name: "신고하기" }));
    expect(screen.getByRole("dialog", { name: "댓글 신고" })).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "댓글 신고" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "댓글" })).toBe(sheet);

    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "댓글" })).toBeNull();
  });

  it("신고 창이 열리면 포커스가 첫 사유로 가고, Tab은 창 안에서만 돌고, 닫으면 연 버튼(⋯)으로 돌아간다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const more = within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: "더보기" });
    more.focus();
    fireEvent.click(more);
    expect(screen.getByRole("dialog", { name: "글 메뉴" }).contains(document.activeElement)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    const first = within(dialog).getByRole("radio", { name: "스팸·광고" });
    expect(document.activeElement).toBe(first);
    // Before a reason is picked [신고하기] is off, so [취소] is the last stop.
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "취소" }));
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    // A focus that somehow left the window is pulled back on the next Tab.
    more.focus();
    fireEvent.keyDown(more, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog", { name: "글 신고" })).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("댓글 ⋮ 메뉴를 Esc로 닫으면 그 ⋮ 로, 신고로 ⋯ 가 사라지면 화면 본문으로 포커스가 간다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: /^댓글/ }));
    const dots = within(screen.getByRole("dialog", { name: "댓글" })).getAllByRole("button", { name: /댓글 메뉴$/ })[0];
    dots.focus();
    fireEvent.click(dots);
    expect(screen.getByRole("dialog", { name: "댓글 메뉴" }).contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(document.activeElement).toBe(dots);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });

    const more = within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: "더보기" });
    more.focus();
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "스팸·광고" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    expect(more.isConnected).toBe(false);
    expect(document.activeElement).toBe(document.querySelector("main"));
  });

  it("신고 사유가 '기타'면 내용을 적어야 보낼 수 있다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    const send = within(dialog).getByRole("button", { name: "신고하기" }) as HTMLButtonElement;
    fireEvent.click(within(dialog).getByRole("radio", { name: "기타" }));
    expect(send.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "다른 블로그 글을 그대로 옮겨 왔어요" } });
    expect(send.disabled).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("dialog", { name: "글 신고" })).toBeNull();
    expect(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).toBeTruthy();
  });

  it("남의 댓글 ⋮ → 신고하기로 신고하면 댓글 창은 열린 채로 그 댓글 글자만 가려진다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).getByRole("button", { name: /^댓글/ }));
    const sheet = screen.getByRole("dialog", { name: "댓글" });
    expect(sheet.textContent).toContain("오늘 저녁 메뉴 정해졌네요.");
    fireEvent.click(within(sheet).getByRole("button", { name: /댓글 메뉴$/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글 메뉴" })).getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "댓글 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "욕설·비방·혐오 표현" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    expect(screen.getByRole("dialog", { name: "댓글" })).toBe(sheet);
    expect(sheet.textContent).not.toContain("오늘 저녁 메뉴 정해졌네요.");
    expect(sheet.textContent).toContain("신고한 댓글이에요.");
    // A second report of the same comment is refused.
    fireEvent.click(within(sheet).getByRole("button", { name: /댓글 메뉴$/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글 메뉴" })).getByRole("button", { name: "신고하기" }));
    expect(screen.queryByRole("dialog", { name: "댓글 신고" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("이미 신고한 댓글이에요.");
  });

  it("글 보기에서 신고하면 그 글이 닫히고 '신고한 글이라 볼 수 없어요.'가 나온다", () => {
    render(<BlogApp slug={["p", "s1"]} category={null} />);
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "저작권 침해" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    expect(screen.queryByRole("article", { name: "10분 만에 만드는 한 그릇 비빔밥" })).toBeNull();
    expect(screen.getByText("신고한 글이라 볼 수 없어요.")).toBeTruthy();
  });

  it("피드에서 신고한 글은 그 사람의 블로그 · 탐색 · 글 주소에서도 보이지 않는다", () => {
    const title = "10분 만에 만드는 한 그릇 비빔밥";
    // Same BlogApp drawn again with another address keeps its state, like moving between /blog pages.
    const { rerender } = render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(within(screen.getByRole("article", { name: title })).getByRole("button", { name: "더보기" }));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "글 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "스팸·광고" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    rerender(<BlogApp slug={["u", "seoyeon"]} category={null} />);
    expect(document.querySelectorAll(".bl-card")).toHaveLength(POSTS.filter((p) => p.userId === "seoyeon" && p.visibility === "public").length - 1);
    expect(document.body.textContent).not.toContain(title);
    rerender(<BlogApp slug={["explore"]} category={null} />);
    expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: title })).toBeNull();
    rerender(<BlogApp slug={["p", "s1"]} category={null} />);
    expect(screen.getByText("신고한 글이라 볼 수 없어요.")).toBeTruthy();
  });

  it("내 댓글 ⋮ 에는 신고하기가 없다", () => {
    render(<BlogApp slug={["p", "h1"]} category={null} me="테스트" />);
    fireEvent.click(screen.getAllByRole("button", { name: /^댓글/ })[0]);
    fireEvent.click(within(screen.getByRole("dialog", { name: "댓글" })).getByRole("button", { name: "테스트 댓글 메뉴" }));
    const menu = screen.getByRole("dialog", { name: "댓글 메뉴" });
    expect(within(menu).queryByRole("button", { name: "신고하기" })).toBeNull();
    expect(within(menu).getByRole("button", { name: "삭제하기" })).toBeTruthy();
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

  it("☰ 와 '전체글 ⌄' 둘 다 카테고리 창을 열고, 글 수를 보여 준다", () => {
    render(<BlogApp slug={["me"]} category={null} />);
    fireEvent.click(screen.getAllByRole("button", { name: "카테고리" })[0]);
    expect(screen.getByRole("dialog", { name: "카테고리" }).textContent).toContain("전체글");
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    fireEvent.click(screen.getByRole("button", { name: /전체글/ }));
    expect(screen.getByRole("dialog", { name: "카테고리" })).toBeTruthy();
  });

  it("휴대폰에서도 'blog ⌄' 메뉴로 이달의 블로그 화면에 갈 수 있다", () => {
    render(<BlogApp slug={[]} category={null} />);
    fireEvent.click(screen.getByRole("button", { name: /blog/ }));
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
