// @vitest-environment jsdom
// 목록 페이지 번호가 주소에 남아 [뒤로]가 앞 페이지로 간다 (hooks/use-page-param.ts). 글 주소가 슬러그여도 글 주인을 찾는다 (postOwner).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { POSTS } from "@/dummy/blog";
import { useFirstPageOn, usePageParam } from "@/hooks/use-page-param";
import { rememberSlug } from "@/utils/blog-routes";
import { postOwner } from "@/utils/server-data";

afterEach(cleanup);

function Pager({ filter }: { filter: string }) {
  const [page, setPage] = usePageParam();
  useFirstPageOn([filter], page, setPage);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (
    <>
      <p data-testid="at">{`${pathname}${search} ${page}`}</p>
      <button onClick={() => setPage(8)}>8</button>
      <button onClick={() => navigate(-1)}>뒤로</button>
    </>
  );
}
const at = () => screen.getByTestId("at").textContent;
const show = (filter: string, entries: string[]) => <MemoryRouter initialEntries={entries}><Pager filter={filter} /></MemoryRouter>;

describe("목록 페이지 번호", () => {
  it("8페이지로 갔다가 뒤로 가면 앞 화면이 아니라 1페이지다", () => {
    render(show("a", ["/moderator", "/blog"]));
    fireEvent.click(screen.getByText("8"));
    expect(at()).toBe("/blog?page=8 8");
    fireEvent.click(screen.getByText("뒤로"));
    expect(at()).toBe("/blog 1");
  });

  it("주소의 페이지로 열리고, 거르기를 바꾸면 다른 값은 두고 1페이지로 간다", () => {
    const { rerender } = render(show("a", ["/blog?page=3&tag=x"]));
    expect(at()).toBe("/blog?page=3&tag=x 3");
    act(() => rerender(show("b", ["/blog?page=3&tag=x"])));
    expect(at()).toBe("/blog?tag=x 1");
  });

  it("이상한 값은 1페이지로 본다", () => {
    render(show("a", ["/blog?page=abc"]));
    expect(at()).toBe("/blog?page=abc 1");
  });
});

it("슬러그 주소로 연 글도 주인을 찾고, 모르는 글은 null", () => {
  const post = POSTS[0];
  rememberSlug(post.id, "제목-슬러그");
  expect(postOwner("제목-슬러그")).toBe(post.userId);
  expect(postOwner(post.id)).toBe(post.userId);
  expect(postOwner("없는-글")).toBeNull();
});
