// @vitest-environment jsdom
// 블로그 관리(/blog/manage, 티스토리 관리 화면 실측 2026-11-20): 주소 · 관리 메뉴 · 각 화면의 버튼이 이 탭 안에서 그대로 동작하는지 검사한다.
// 서버 저장은 아직 없으므로 "이 탭에서만" 바뀌는 것까지 본다(button_action.md 8-13).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render as draw, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { render } from "./render";
import { CATEGORIES, ME, POSTS } from "../src/dummy/blog";
import { PLUGINS } from "../src/dummy/blog-manage";
import { blogHref, MANAGE_PAGES, parseBlogPath, type ManagePage } from "../src/utils/blog-routes";
import BlogApp from "../src/screens/blog";

const phone = vi.hoisted(() => ({ on: false }));
vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => phone.on }));
afterEach(() => { cleanup(); phone.on = false; vi.restoreAllMocks(); });

const open = (page: ManagePage) => render(<BlogApp slug={["manage", ...(page ? page.split("/") : [])]} category={null} />);
const mine = POSTS.filter((p) => p.userId === ME);

describe("책갈피(북마크)", () => {
  it("글의 책갈피를 누르면 북마크되고, ☰ 북마크 화면(/blog/bookmarks)에 그 글만 모인다. 다시 누르면 빠진다", () => {
    const { rerender } = render(<BlogApp slug={["me"]} category={null} />);
    const first = [...mine].sort((a, b) => b.at.localeCompare(a.at))[0];
    const card = screen.getAllByRole("link", { name: new RegExp(first.title) }).map((a) => a.closest("li")!).find((li) => li.closest(".bl-sections") === null)!;
    fireEvent.click(within(card).getByRole("button", { name: "북마크" }));
    expect(within(card).getByRole("button", { name: "북마크 해제" }).getAttribute("aria-pressed")).toBe("true");
    rerender(<BlogApp slug={["bookmarks"]} category={null} />);
    expect(screen.getByRole("heading", { name: "북마크" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "북마크 해제" })).toHaveLength(1);
    expect(screen.getByText(first.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "북마크 해제" }));
    expect(screen.getByText(/북마크한 글이 없어요/)).toBeTruthy();
  });

  it("북마크 주소는 bookmarks 하나뿐이다", () => {
    expect(parseBlogPath(["bookmarks"])).toEqual({ screen: "bookmarks" });
    expect(blogHref.bookmarks).toBe("/blog/bookmarks");
  });
});

describe("내 블로그 왼쪽 메뉴 접기", () => {
  it("[←]를 누르면 메뉴가 접혀 [→]만 남고, [→]를 누르면 다시 펴진다", () => {
    const { container } = render(<BlogApp slug={["me"]} category={null} />);
    const side = () => screen.getByRole("complementary", { name: "블로그 사이드바" });
    expect(within(side()).getByText("분류 전체보기", { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "메뉴 접기" }));
    expect(within(side()).queryByText("분류 전체보기", { exact: false })).toBeNull();
    expect(container.querySelector(".bl")?.className).toContain("is-side-closed");
    fireEvent.click(screen.getByRole("button", { name: "메뉴 펴기" }));
    expect(within(side()).getByText("분류 전체보기", { exact: false })).toBeTruthy();
    expect(container.querySelector(".bl")?.className).not.toContain("is-side-closed");
  });

  it("맨 위 줄은 [뒤로 가기] · [메뉴 접기/펴기] · [블로그 홈] 순서이고, 접어도 셋 다 남는다 (팀장 2026-12-12)", () => {
    render(<BlogApp slug={["me"]} category={null} />);
    const side = () => screen.getByRole("complementary", { name: "블로그 사이드바" });
    const names = () => [...side().querySelectorAll(".bl-side-top > *")].map((el) => el.getAttribute("aria-label"));
    expect(names()).toEqual(["뒤로 가기", "메뉴 접기", "블로그 홈"]);
    expect(within(side()).getByRole("link", { name: "블로그 홈" }).getAttribute("href")).toBe("/blog");
    fireEvent.click(within(side()).getByRole("button", { name: "메뉴 접기" }));
    expect(names()).toEqual(["뒤로 가기", "메뉴 펴기", "블로그 홈"]);
    expect(within(side()).getByRole("link", { name: "블로그 홈" }).getAttribute("href")).toBe("/blog");
  });

  it("[뒤로 가기]는 이 탭의 앞 화면으로, 주소로 바로 열었으면 블로그 홈으로 간다", () => {
    const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
    const app = (
      <Routes>
        <Route path="/blog/*" element={<><BlogApp slug={["me"]} category={null} /><Where /></>} />
        <Route path="*" element={<Where />} />
      </Routes>
    );
    // 주소로 바로 연 첫 화면: 앞 화면이 없으니 블로그 홈.
    render(app, "/blog/me");
    fireEvent.click(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByTestId("where").textContent).toBe("/blog");
    cleanup();
    // 앞 화면이 있으면 그리로.
    draw(<MemoryRouter initialEntries={["/before", "/blog/me"]} initialIndex={1}>{app}</MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByTestId("where").textContent).toBe("/before");
  });
});

describe("주소와 관리 메뉴", () => {
  it("티스토리와 같은 관리 주소만 열리고, 모르는 주소는 첫 화면이다", () => {
    for (const page of MANAGE_PAGES) expect(parseBlogPath(["manage", ...(page ? page.split("/") : [])])).toEqual({ screen: "manage", page });
    expect(parseBlogPath(["manage", "revenue"])).toEqual({ screen: "feed" });
    expect(blogHref.manage("statistics/blog")).toBe("/blog/manage/statistics/blog");
  });

  it("관리 메뉴는 티스토리 순서의 묶음이고 수익은 없으며, 지금 화면이 선택돼 있다", () => {
    open("design/sidebar");
    const menu = screen.getByRole("complementary", { name: "블로그 관리 메뉴" });
    expect(within(menu).getAllByRole("region").map((s) => s.getAttribute("aria-label"))).toEqual(["콘텐츠", "댓글·방명록", "통계", "꾸미기", "플러그인", "링크", "관리"]);
    expect(menu.textContent).not.toContain("수익");
    expect(within(menu).getByRole("link", { current: "page" }).textContent).toBe("사이드바");
  });

  it("[글쓰기 ⌄]는 글 · 공지 · 서식 · 페이지를 펼치고 각각 글쓰기 화면으로 간다", () => {
    open("");
    fireEvent.click(screen.getByRole("button", { name: "글 쓰기 메뉴 열기" }));
    expect(screen.getByRole("link", { name: "공지" }).getAttribute("href")).toBe(`${blogHref.write}?type=notice`);
    expect(screen.getByRole("link", { name: "글" }).getAttribute("href")).toBe(blogHref.write);
  });

  it("휴대폰은 관리 메뉴를 '관리 메뉴'로 접어 둔다", () => {
    phone.on = true;
    open("posts");
    expect(screen.getByText("관리 메뉴", { selector: "summary" })).toBeTruthy();
  });
});

describe("글 관리", () => {
  it("내 글만 최신순으로 보이고, 체크하기 전에는 [변경]을 누를 수 없다", () => {
    open("posts");
    const rows = screen.getAllByRole("checkbox").slice(1);
    expect(rows).toHaveLength(mine.length);
    expect(screen.getByRole("button", { name: /변경/ }).hasAttribute("disabled")).toBe(true);
  });

  it("체크한 글을 [변경 → 비공개]로 바꾸면 상태별 보기 '비공개'에 나온다", () => {
    open("posts");
    const first = [...mine].sort((a, b) => b.at.localeCompare(a.at))[0];
    fireEvent.click(screen.getByRole("checkbox", { name: `${first.title} 선택` }));
    fireEvent.click(screen.getByRole("button", { name: /변경/ }));
    fireEvent.click(within(screen.getByRole("menu", { name: "변경" })).getByRole("menuitem", { name: "비공개" }));
    fireEvent.click(screen.getByRole("button", { name: /보기/ }));
    fireEvent.click(within(screen.getByRole("menu", { name: "보기" })).getByRole("menuitem", { name: "비공개" }));
    expect(screen.getByRole("link", { name: first.title })).toBeTruthy();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1 + mine.filter((p) => p.visibility === "private").length + 1);
  });

  it("[삭제]는 확인을 받은 뒤 목록에서 빼고, 취소하면 그대로다", () => {
    open("posts");
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const del = () => screen.getAllByRole("button", { name: "삭제" })[0];
    fireEvent.click(del());
    expect(screen.getAllByRole("checkbox")).toHaveLength(1 + mine.length);
    fireEvent.click(del());
    expect(screen.getAllByRole("checkbox")).toHaveLength(mine.length);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("검색은 제목으로 거르고, 닫으면 다시 전체가 보인다", () => {
    open("posts");
    const toolbar = () => document.querySelector(".bm-toolbar") as HTMLElement;
    fireEvent.click(within(toolbar()).getByRole("button", { name: "검색" }));
    fireEvent.change(screen.getByLabelText("글 관리 검색어"), { target: { value: "커피" } });
    fireEvent.submit(toolbar());
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(1 + mine.length);
  });
});

describe("카테고리 관리", () => {
  it("글이 있는 카테고리는 [삭제]가 꺼져 있고, 빈 카테고리를 추가하면 개수가 늘고 저장 버튼이 켜진다", () => {
    open("category");
    const list = screen.getByRole("list", { name: "카테고리 목록" });
    const used = CATEGORIES[ME].filter((c) => mine.some((p) => p.category === c));
    expect(within(list).getAllByRole("button", { name: "삭제" }).filter((b) => b.hasAttribute("disabled"))).toHaveLength(used.length);
    expect(screen.getAllByRole("button", { name: "변경사항 저장" })[0].hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /카테고리 추가/ }));
    fireEvent.change(screen.getByLabelText("카테고리 이름"), { target: { value: "사진" } });
    fireEvent.click(within(document.querySelector(".bm-add-form") as HTMLElement).getByRole("button", { name: "추가" }));
    expect(within(list).getByText("사진")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "변경사항 저장" })[0].hasAttribute("disabled")).toBe(false);
  });
});

describe("설정 화면", () => {
  it("콘텐츠 설정: 고르기 칸에서 값을 바꾸면 [변경사항 저장]이 켜지고, 누르면 안내 후 다시 꺼진다", () => {
    open("setting/contents");
    const save = screen.getByRole("button", { name: "변경사항 저장" });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "기본 글 상태: 비공개" }));
    fireEvent.click(screen.getByRole("option", { name: "공개" }));
    expect(screen.getByRole("button", { name: "기본 글 상태: 공개" })).toBeTruthy();
    fireEvent.click(save);
    expect(screen.getByRole("status").textContent).toContain("이 탭에서만");
    expect(save.hasAttribute("disabled")).toBe(true);
  });

  it("댓글·방명록 설정: 스팸필터 IP를 추가하면 목록에 들어가고, 방명록을 비허용하면 작성 권한 줄이 사라진다", () => {
    open("setting/comments");
    fireEvent.change(screen.getByLabelText("IP 필터링"), { target: { value: "1.2.3.4" } });
    fireEvent.click(screen.getByRole("button", { name: "IP 필터링 추가" }));
    expect(screen.getByText("1.2.3.4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "방명록 허용: 허용" }));
    fireEvent.click(screen.getByRole("option", { name: "비허용" }));
    expect(screen.queryByRole("button", { name: /방명록 작성 권한/ })).toBeNull();
  });

  it("나의 링크: 주소와 이름을 넣어야 [추가]가 켜지고, 추가하면 개수가 1/100 이 된다", () => {
    open("link/my");
    fireEvent.click(screen.getByRole("button", { name: /링크 추가/ }));
    const add = screen.getByRole("button", { name: "추가" });
    fireEvent.change(screen.getByLabelText("url을 입력해주세요"), { target: { value: "https://example.com" } });
    expect(add.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "예시" } });
    fireEvent.click(add);
    expect(screen.getByText("예시 (https://example.com)")).toBeTruthy();
    expect(screen.getByText("1").closest(".bm-count")?.textContent).toBe("1 / 100");
  });

  it("사이드바: 모듈을 빼면 기본 모듈로 옮겨 가고, 초기화하면 처음 순서로 돌아온다", () => {
    open("design/sidebar");
    fireEvent.click(screen.getByRole("button", { name: "태그 삭제" }));
    expect(screen.getByRole("button", { name: "태그 추가" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /초기화/ }));
    expect(screen.getByRole("button", { name: "태그 삭제" })).toBeTruthy();
  });
});

describe("통계 · 꾸미기 · 플러그인", () => {
  it("방문 통계: 기본은 일간 조회수이고 오늘이 골라져 있으며, 주간으로 바꾸면 마지막 막대가 '이번주'다", () => {
    open("statistics/blog");
    const bars = () => screen.getAllByRole("button").filter((b) => b.className.includes("bm-bar"));
    expect(bars().at(-1)?.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "주간" }));
    expect(screen.getByText("이번주")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("주간 조회수");
  });

  it("스킨 변경 · 스킨 편집 · 메뉴바/구독 설정은 메뉴에도 주소에도 없다(사용자 2026-11-20)", () => {
    open("");
    const menu = screen.getByRole("complementary", { name: "블로그 관리 메뉴" });
    expect(menu.textContent).not.toContain("스킨");
    expect(within(within(menu).getByRole("region", { name: "꾸미기" })).getAllByRole("link").map((a) => a.textContent)).toEqual(["사이드바", "메뉴", "모바일"]);
    expect(menu.textContent).not.toContain("메뉴바");
    expect(parseBlogPath(["manage", "design", "skin"])).toEqual({ screen: "feed" });
    expect(parseBlogPath(["manage", "design", "setting"])).toEqual({ screen: "feed" });
  });

  it("플러그인: 카드를 누르면 설명 창이 열리고, [적용]하면 '사용중' 표시가 붙는다", () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
    open("plugins");
    const off = PLUGINS.find((p) => !p.on)!;
    const card = screen.getAllByRole("button").find((b) => b.className === "bm-plugin" && b.textContent?.includes(off.text))!;
    expect(card.textContent).not.toContain("사용중");
    fireEvent.click(card);
    fireEvent.click(screen.getByRole("button", { name: "적용" }));
    expect(card.textContent).toContain("사용중");
  });
});

// 사용자 2026-11-21: 내 블로그 메뉴의 '홈 피드'는 '홈', '홈편집' 대신 '설정'. 설정은 네이버 블로그 관리처럼 탭 · 왼쪽 메뉴 · 본문이고,
// 넓은 화면의 홈편집은 설정 > 꾸미기 설정 안에서 열린다(휴대폰은 앱처럼 홈편집 화면 그대로).
describe("설정", () => {
  it("내 블로그 왼쪽 메뉴는 '홈 피드' 대신 '홈'이고, '설정'은 왼쪽이 아니라 ☰ 메뉴에 있다", () => {
    render(<BlogApp slug={["me"]} category={null} />);
    const menu = screen.getByRole("navigation", { name: "블로그 메뉴" });
    expect(within(menu).getByRole("link", { name: "홈" }).getAttribute("href")).toBe(blogHref.feed);
    expect(within(menu).queryByRole("link", { name: "홈 피드" })).toBeNull();
    expect(within(menu).queryByRole("link", { name: "설정" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "메뉴" }));
    const drawer = screen.getByRole("navigation", { name: "메뉴" });
    expect(within(within(drawer).getByRole("group", { name: "다이어리" })).getAllByRole("button").at(-1)?.textContent?.trim()).toBe("설정");
  });

  it("설정 첫 화면은 기본 설정 > 블로그 정보이고, 블로그명을 고치면 [확인]이 켜진다", () => {
    render(<BlogApp slug={["me", "settings"]} category={null} />);
    // 사용자 2026-11-21: 위 탭(기본 설정 · 꾸미기 설정 · 메뉴·글 관리 · 내 블로그 통계)은 없고 설정만 나온다.
    expect(screen.queryByRole("navigation", { name: "설정 탭" })).toBeNull();
    const menu = screen.getByRole("navigation", { name: "설정 메뉴" });
    expect(within(menu).getByRole("link", { current: "page" }).textContent).toBe("블로그 정보");
    expect(within(menu).getAllByRole("region").map((g) => g.getAttribute("aria-label"))).toEqual(["기본 정보 관리", "사생활 보호", "스팸 차단 관리", "이웃 관리", "메뉴·글 관리", "모바일"]);
    expect(within(menu).queryByText("방문집계 보호 설정")).toBeNull();
    const ok = screen.getByRole("button", { name: "확인" });
    expect(ok.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("블로그명"), { target: { value: "새 이름" } });
    expect(ok.hasAttribute("disabled")).toBe(false);
    fireEvent.click(ok);
    expect(screen.getByRole("status").textContent).toContain("이 탭에서만");
  });

  it("넓은 화면에서 /blog/me/edit 는 설정 > 모바일 > 모바일 화면 관리(홈편집)로 열리고, 휴대폰은 홈편집 화면 그대로다", () => {
    render(<BlogApp slug={["me", "edit"]} category={null} />);
    expect(within(screen.getByRole("navigation", { name: "설정 메뉴" })).getByRole("link", { current: "page" }).textContent).toBe("모바일 화면 관리");
    expect(screen.getByRole("heading", { name: "홈편집" })).toBeTruthy();
    cleanup();
    phone.on = true;
    render(<BlogApp slug={["me", "edit"]} category={null} />);
    expect(screen.queryByRole("navigation", { name: "설정 메뉴" })).toBeNull();
    expect(screen.getByRole("heading", { name: "홈편집" })).toBeTruthy();
  });

  it("블로그 초기화는 쓴 글과 올린 사진 · 동영상을 모두 지운다고 알리고, 확인 문구를 입력하고 확인을 받은 뒤에만 진행한다", () => {
    render(<BlogApp slug={["me", "settings", "reset"]} category={null} />);
    expect(screen.getByText(/작성한 글과 업로드한 사진 · 동영상을 모두 지우고/)).toBeTruthy();
    const button = screen.getByRole("button", { name: "블로그 초기화" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "확인 문구" }), { target: { value: "초기화" } });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "확인 문구" }), { target: { value: "블로그 초기화" } });
    expect(button.disabled).toBe(false);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole("button", { name: "블로그 초기화" }));
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "블로그 초기화" }));
    expect(screen.getByRole("status").textContent).toContain("초기화");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(parseBlogPath(["me", "settings", "visit"])).toEqual({ screen: "feed" });
  });

  it("휴대폰 아래 탭의 탐색은 돋보기 아이콘이다", () => {
    phone.on = true;
    render(<BlogApp slug={["me"]} category={null} />);
    const explore = within(screen.getByRole("navigation", { name: "블로그 메뉴" })).getByRole("link", { name: "탐색" });
    expect(explore.querySelector("svg")?.getAttribute("class")).toContain("lucide-search");
  });

  it("설정 주소는 정해진 페이지만 열리고, 서체 설정은 고르기 칸으로 바꾼다", () => {
    expect(parseBlogPath(["me", "settings", "font"])).toEqual({ screen: "settings", page: "font" });
    expect(parseBlogPath(["me", "settings", "nope"])).toEqual({ screen: "feed" });
    render(<BlogApp slug={["me", "settings", "font"]} category={null} />);
    fireEvent.change(screen.getByLabelText("기본 서체"), { target: { value: "나눔명조" } });
    expect(screen.getByRole("button", { name: "확인" }).hasAttribute("disabled")).toBe(false);
  });
});
