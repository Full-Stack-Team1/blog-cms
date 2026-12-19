// @vitest-environment jsdom
// 이달의 블로그(#589, #592): 책장에 블로그마다 책 한 권, 표지는 이번 달 인기 글, 누르면 공책이 펼쳐지고 다시 누르면 접힌다.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { MONTHLY_BLOGS, POSTS, USERS } from "../src/dummy/blog";
import { MONTHLY_INFO } from "../src/utils/server-data";
import { coverPost } from "../src/screens/blog-monthly/monthly-view";
import BlogApp from "../src/screens/blog";

const show = () => render(<BlogApp slug={["monthly"]} category={null} />);
const books = () => [...document.querySelectorAll(".bm-book")];
const tabs = () => [...document.querySelectorAll(".bm-tabs button")];
const opened = () => document.querySelector(".bm-fold.is-open .bm-who h2")?.textContent;
const title = (i: number) => USERS[MONTHLY_BLOGS[i]].blogTitle;

afterEach(() => { cleanup(); for (const id of MONTHLY_BLOGS) delete MONTHLY_INFO[id]; });

describe("이달의 블로그", () => {
  it("서버가 준 순서대로 순위 없이 놓고, 처음에는 공책이 접혀 있다", () => {
    show();
    expect(books().map((b) => b.querySelector("small")?.textContent)).toEqual(MONTHLY_BLOGS.map((_, i) => title(i)));
    expect(document.querySelector(".bm-month")?.textContent).not.toMatch(/\d위|순위|많이 쓴/);
    expect(opened()).toBeUndefined();
    expect(document.querySelector(".bm-fold")?.hasAttribute("inert")).toBe(true);
  });

  it("책을 누르면 펼쳐지고, 같은 책을 다시 누르면 접힌다", () => {
    show();
    fireEvent.click(books()[1]);
    expect(opened()).toBe(title(1));
    expect(books()[1].getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(books()[2]);
    expect(opened()).toBe(title(2));
    fireEvent.click(books()[2]);
    expect(opened()).toBeUndefined();
    expect(books()[2].getAttribute("aria-expanded")).toBe("false");
  });

  it("색 탭은 다른 블로그를 펼치고, [공책 덮기]는 접는다", () => {
    show();
    fireEvent.click(books()[0]);
    fireEvent.click(tabs()[2]);
    expect(opened()).toBe(title(2));
    fireEvent.click(screen.getByText("공책 덮기"));
    expect(opened()).toBeUndefined();
  });

  it("표지는 서버가 고른 인기 글이고, 이번 달 글이 없으면 없다고 적는다", () => {
    MONTHLY_INFO[MONTHLY_BLOGS[0]] = { postCount: 3, photos: [], topPost: { id: "p-top", title: "이번 달 인기 글", excerpt: "", photo: "/api/media/m-top" } };
    MONTHLY_INFO[MONTHLY_BLOGS[1]] = { postCount: 3, photos: [], topPost: null };
    show();
    expect(books()[0].querySelector("b")?.textContent).toBe("이번 달 인기 글");
    expect(books()[0].querySelector("img")?.getAttribute("src")).toBe("/api/media/m-top");
    expect(books()[1].querySelector("b")?.textContent).toBe("이번 달에는 아직 글이 없어요");
    expect(books()[1].querySelector("img")).toBeNull();
    fireEvent.click(books()[0]);
    expect(document.querySelector(".bm-top a")?.textContent).toBe("이번 달 인기 글");
    expect(document.querySelector(".bm-photos")).toBeNull();
    fireEvent.click(books()[1]);
    expect(document.querySelector(".bm-top")).toBeNull();
  });

  it("예시 글도 공감, 조회수, 최신 순서로 고르고 다른 달과 비공개 글은 뺀다", () => {
    const base = { ...POSTS[0], userId: "cover-test", visibility: "public" as const, photos: [], likes: 1, reads: 1 };
    const made = [
      { ...base, id: "old", at: "2026-10-30T10:00:00", likes: 99 },
      { ...base, id: "private", at: "2026-11-03T10:00:00", likes: 99, visibility: "private" as const },
      { ...base, id: "few-reads", at: "2026-11-09T10:00:00", likes: 5 },
      { ...base, id: "more-reads", at: "2026-11-02T10:00:00", likes: 5, reads: 8 },
      { ...base, id: "few-likes", at: "2026-11-10T10:00:00", reads: 50 },
    ];
    POSTS.push(...made);
    try {
      expect(coverPost("cover-test", "2026-11")?.id).toBe("more-reads");
      expect(coverPost("cover-test", "2026-09")).toBeNull();
    } finally {
      POSTS.splice(-made.length);
    }
  });
});
