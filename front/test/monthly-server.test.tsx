// @vitest-environment jsdom
// 이달의 블로그(#589): 서버 블로그는 펼칠 때 공개 글을 한 번만 가져온다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

const loadBlog = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("@/utils/server-data", async (orig) => ({ ...(await orig<object>()), loadBlog, isGuest: () => false }));
vi.mock("@/utils/local-auth", async (orig) => ({ ...(await orig<object>()), usesLocalAuth: () => false }));

import { render } from "./render";
import { MONTHLY_BLOGS, USERS } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";

const IDS = ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002"];
const saved = [...MONTHLY_BLOGS];
afterEach(() => { cleanup(); MONTHLY_BLOGS.splice(0, MONTHLY_BLOGS.length, ...saved); for (const id of IDS) delete USERS[id]; });

describe("이달의 블로그 글 가져오기", () => {
  it("펼친 블로그만 가져오고, 다시 펼치면 또 가져오지 않는다", async () => {
    for (const id of IDS) USERS[id] = { ...USERS.hana, id, blogTitle: id.slice(0, 4) };
    MONTHLY_BLOGS.splice(0, MONTHLY_BLOGS.length, ...IDS);
    render(<BlogApp slug={["monthly"]} category={null} />);
    const books = document.querySelectorAll(".bm-book");
    expect(loadBlog).not.toHaveBeenCalled();
    fireEvent.click(books[0]);
    expect(screen.getByText("글을 가져오고 있어요.")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("아직 보여 줄 글이 없어요.")).toBeTruthy());
    expect(loadBlog.mock.calls).toEqual([[IDS[0]]]);
    fireEvent.click(books[1]);
    await waitFor(() => expect(screen.getByText("아직 보여 줄 글이 없어요.")).toBeTruthy());
    fireEvent.click(books[0]);
    expect(loadBlog.mock.calls).toEqual([[IDS[0]], [IDS[1]]]);
  });
});
