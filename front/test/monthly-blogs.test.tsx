// @vitest-environment jsdom
// 이달의 블로그(#589): 공책과 책장으로 블로그를 소개한다. 순위 화면이 아니다.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent } from "@testing-library/react";
import { render } from "./render";
import { MONTHLY_BLOGS, USERS } from "../src/dummy/blog";
import { MONTHLY_INFO } from "../src/utils/server-data";
import BlogApp from "../src/screens/blog";

const show = () => render(<BlogApp slug={["monthly"]} category={null} />);
const books = () => [...document.querySelectorAll(".bm-book button")];
const tabs = () => [...document.querySelectorAll(".bm-tabs button")];
const opened = () => document.querySelector(".bm-who h2")?.textContent;
const title = (i: number) => USERS[MONTHLY_BLOGS[i]].blogTitle;

afterEach(() => { cleanup(); for (const id of MONTHLY_BLOGS) delete MONTHLY_INFO[id]; });

describe("이달의 블로그", () => {
  it("순위 없이 서버가 준 순서대로 꽂고, 첫 블로그를 공책에 펼친다", () => {
    show();
    expect(books().map((b) => b.getAttribute("aria-label"))).toEqual(MONTHLY_BLOGS.map((_, i) => `${title(i)} 펼치기`));
    expect(opened()).toBe(title(0));
    expect(document.querySelector(".bm-month")?.textContent).not.toMatch(/\d위|순위|많이 쓴/);
  });

  it("책이나 색 탭을 누르면 그 블로그가 펼쳐진다", () => {
    show();
    fireEvent.click(books()[1]);
    expect(opened()).toBe(title(1));
    fireEvent.click(tabs()[2]);
    expect(opened()).toBe(title(2));
    expect(books()[2].getAttribute("aria-pressed")).toBe("true");
  });

  it("최근 글은 5개까지 나오고, 사진이 없으면 사진 자리를 만들지 않는다", () => {
    MONTHLY_INFO[MONTHLY_BLOGS[0]] = { postCount: 3, photos: [] };
    show();
    const links = document.querySelectorAll(".bm-posts a");
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(5);
    expect(document.querySelector(".bm-photos")).toBeNull();
  });
});
