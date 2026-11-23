// @vitest-environment jsdom
// 화면마다 브라우저 탭 제목(document.title)이 바뀐다(이슈 #9). 남의 비공개 글은 제목도 보이지 않는다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { render } from "./render";
import { USERS } from "../src/dummy/blog";
import { parseBlogPath } from "../src/utils/blog-routes";
import { pageTitle, POST_FALLBACK } from "../src/utils/page-title";
import { SITE_NAME } from "../src/hooks/use-page-title";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);

const ME_NAME = "테스트";
/** "/blog/explore" → its tab title. */
const title = (path: string, category: string | null = null) => pageTitle(parseBlogPath(path.split("/").filter(Boolean).slice(1), category), ME_NAME);

describe("화면 이름", () => {
  it("메뉴에 보이는 이름이 탭 제목이 된다", () => {
    expect(title("/blog")).toBe("블로그 홈");
    expect(title("/blog/explore")).toBe("주제별 보기");
    expect(title("/blog/monthly")).toBe("이달의 블로그");
    expect(title("/blog/manage/posts")).toBe("블로그 관리");
    expect(title("/blog/me/settings/font")).toBe("설정");
  });

  it("블로그는 블로그 이름, 카테고리가 있으면 카테고리를 앞에 붙인다", () => {
    expect(title("/blog/me")).toBe(`${ME_NAME}님의 블로그`);
    expect(title("/blog/u/hana")).toBe(USERS.hana.blogTitle);
    expect(title("/blog/u/hana", "국내여행")).toBe(`국내여행 - ${USERS.hana.blogTitle}`);
  });
});

describe("글 제목", () => {
  it("공개 글과 내 비공개 글은 글 제목을 쓴다", () => {
    expect(title("/blog/p/h2")).toBe("처음 가 본 산악 마을, 3일 일정 정리");
    expect(title("/blog/p/p4")).toBe("나만 보는 메모: 다음 달 계획");
  });

  it("남의 비공개 글과 없는 글은 제목을 숨긴다", () => {
    expect(title("/blog/p/h3")).toBe(POST_FALLBACK);
    expect(title("/blog/p/none")).toBe(POST_FALLBACK);
  });
});

describe("화면에 그릴 때", () => {
  it("열면 탭 제목이 바뀌고, 닫으면 사이트 이름으로 돌아간다", () => {
    const { unmount } = render(<BlogApp slug={["explore"]} category={null} me={ME_NAME} />);
    expect(document.title).toBe(`주제별 보기 | ${SITE_NAME}`);
    unmount();
    expect(document.title).toBe(SITE_NAME);
  });
});
