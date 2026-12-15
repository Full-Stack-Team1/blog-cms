// 분류 목록: 카테고리 없는 글이 있으면 "카테고리 없음" 줄도 나와 줄들의 합이 전체보기와 같다.
import { describe, expect, it } from "vitest";
import type { BlogPost } from "../src/dummy/blog";
import { shownCategories } from "../src/utils/blog-view";

const post = (category: string) => ({ category }) as BlogPost;

describe("분류 목록의 카테고리 없음", () => {
  it("카테고리 없는 글이 있을 때만 맨 아래에 붙는다", () => {
    expect(shownCategories(["여행", "Git"], [post("여행"), post("카테고리 없음")])).toEqual(["여행", "Git", "카테고리 없음"]);
    expect(shownCategories(["여행"], [post("여행")])).toEqual(["여행"]);
    expect(shownCategories(["카테고리 없음"], [post("카테고리 없음")])).toEqual(["카테고리 없음"]);
  });
});
