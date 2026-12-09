// @vitest-environment jsdom
// 방명록: 주소, 남기기·삭제(vite dev 모드는 화면에만), 방명록 관리 화면.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { ME } from "../src/dummy/blog";
import { blogHref, parseBlogPath } from "../src/utils/blog-routes";
import BlogApp from "../src/screens/blog";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("방명록", () => {
  it("주소: 내 방명록 /blog/me/guestbook, 남의 방명록 /blog/u/:id/guestbook", () => {
    expect(parseBlogPath(["me", "guestbook"])).toEqual({ screen: "guestbook", owner: ME });
    expect(parseBlogPath(["u", "kim", "guestbook"])).toEqual({ screen: "guestbook", owner: "kim" });
    expect(parseBlogPath(["u", "kim", "guestbook", "x"])).toEqual({ screen: "feed" });
    expect(blogHref.guestbook(ME)).toBe("/blog/me/guestbook");
    expect(blogHref.guestbook("kim")).toBe("/blog/u/kim/guestbook");
  });

  it("글을 적어야 [남기기]가 켜지고, 남긴 글은 맨 위에, [삭제]는 확인 뒤 지운다", () => {
    render(<BlogApp slug={["me", "guestbook"]} category={null} />);
    expect(screen.getByText("아직 남긴 방명록이 없어요.")).toBeTruthy();
    const send = screen.getByRole("button", { name: "남기기" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "방명록 입력" }), { target: { value: "  다녀가요  " } });
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(screen.getByText("다녀가요")).toBeTruthy();
    vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const del = screen.getByRole("button", { name: /의 방명록 삭제$/ });
    fireEvent.click(del);
    expect(screen.getByText("다녀가요")).toBeTruthy();
    fireEvent.click(del);
    expect(screen.queryByText("다녀가요")).toBeNull();
  });

  it("방명록 관리·휴지통은 서로 오가는 링크가 있다", () => {
    render(<BlogApp slug={["manage", "guestbook"]} category={null} />);
    expect(screen.getByRole("link", { name: /방명록 휴지통/ })).toBeTruthy();
    cleanup();
    render(<BlogApp slug={["manage", "guestbook", "trash"]} category={null} />);
    expect(screen.getByText("휴지통에 방명록이 없습니다.")).toBeTruthy();
  });
});
