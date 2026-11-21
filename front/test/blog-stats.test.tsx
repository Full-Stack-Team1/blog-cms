// @vitest-environment jsdom
// 블로그 통계(사용자 2026-11-20): 넓은 화면의 통계는 티스토리 관리 화면(블로그관리 홈 · 방문 통계)이고 왼쪽은 관리 메뉴,
// 휴대폰은 앱의 4탭 통계 화면 그대로, ☰ '기록 분석'은 블로그 통계로 가는지 검사한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { render } from "./render";
import { MENU } from "../src/components/navigation-drawer";
import { DAILY_VIEWS, DAILY_VISITORS, ME, NEIGHBORS_OF_ME, POSTS } from "../src/dummy/blog";
import { blogHref, parseBlogPath } from "../src/utils/blog-routes";
import BlogApp from "../src/screens/blog";

const phone = vi.hoisted(() => ({ on: false }));
vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => phone.on }));
afterEach(() => { cleanup(); phone.on = false; });

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
const number = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

describe("넓은 화면 통계 = 블로그관리 홈", () => {
  it("오늘 · 어제 · 누적 조회수와 방문자, 구독자를 더미 숫자대로 보여 주고, [통계]는 방문 통계로 간다", () => {
    render(<BlogApp slug={["me", "stats"]} category={null} />);
    const last = DAILY_VIEWS.length - 1;
    expect(number("오늘 조회수")).toBe(String(DAILY_VIEWS[last]));
    expect(number("어제 조회수")).toBe(String(DAILY_VIEWS[last - 1]));
    expect(number("누적 조회수")).toBe(String(sum(DAILY_VIEWS)));
    expect(number("오늘 방문자")).toBe(String(DAILY_VISITORS[last]));
    expect(number("누적 방문자")).toBe(String(sum(DAILY_VISITORS)));
    expect(number("구독자")).toBe(String(NEIGHBORS_OF_ME.length));
    expect(screen.getByRole("link", { name: /^통계/ }).getAttribute("href")).toBe(blogHref.manage("statistics/blog"));
  });

  it("그래프는 하루에 점 하나이고 오늘이 골라져 있으며, 인기글은 내 공개 글을 조회수 순서로 보인다", () => {
    render(<BlogApp slug={["manage"]} category={null} />);
    const points = screen.getAllByRole("button", { pressed: true }).filter((b) => b.className.includes("bm-chart-point"));
    expect(points).toHaveLength(1);
    expect(screen.getAllByRole("button").filter((b) => b.className.includes("bm-chart-point"))).toHaveLength(DAILY_VIEWS.length);
    const popular = within(screen.getByRole("heading", { name: "인기글" }).closest("section")!).getAllByRole("link").map((a) => a.textContent);
    expect(popular).toEqual(POSTS.filter((p) => p.userId === ME && p.visibility === "public").sort((a, b) => b.reads - a.reads).map((p) => p.title));
  });

  it("왼쪽은 관리 메뉴(블로그관리 홈 선택)이고 개인 블로그 사이드바는 없다", () => {
    render(<BlogApp slug={["me", "stats"]} category={null} />);
    const menu = screen.getByRole("complementary", { name: "블로그 관리 메뉴" });
    expect(within(menu).getByRole("link", { current: "page" }).textContent).toContain("블로그관리 홈");
    expect(screen.queryByRole("complementary", { name: "블로그 사이드바" })).toBeNull();
  });

  it("상세 주소(/blog/me/stats/detail)는 넓은 화면에서 방문 통계를 연다", () => {
    render(<BlogApp slug={["me", "stats", "detail"]} category={null} />);
    expect(screen.getByRole("heading", { name: "방문 통계" })).toBeTruthy();
  });
});

describe("휴대폰 통계와 주소", () => {
  it("휴대폰은 /blog/me/stats 에서 지금처럼 4탭 화면을 보여 준다", () => {
    phone.on = true;
    render(<BlogApp slug={["me", "stats"]} category={null} />);
    expect(screen.getByRole("tab", { name: "일간현황" })).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "블로그 관리 메뉴" })).toBeNull();
  });

  it("상세 주소는 정확히 me/stats/detail 일 때만 열리고, ☰ '기록 분석'은 블로그 통계로 간다", () => {
    expect(parseBlogPath(["me", "stats", "detail"])).toEqual({ screen: "statsDetail" });
    expect(parseBlogPath(["me", "stats", "other"])).toEqual({ screen: "feed" });
    expect(MENU.find((t) => t.label === "기록 분석")?.href).toBe(blogHref.stats);
  });
});
