// 글 공감 ♡ 입력·응답 (post-likes-schema.ts).
import { describe, expect, it } from "vitest";
import { LIKE_IDS_MAX, likesClosed, parseLikeIds, toPostCounts } from "../src/routes/post-likes-schema";

const fails = (value: unknown) => expect(() => parseLikeIds(value)).toThrow(expect.objectContaining({ status: 400 }));

describe("공감 수 ids", () => {
  it("쉼표로 나누고 앞뒤 공백·빈 칸은 빼고, 같은 id는 한 번만(보낸 순서대로)", () => {
    expect(parseLikeIds("b, a ,,b")).toEqual(["b", "a"]);
  });

  it("없음·빈 값·쉼표만·배열(?ids=a&ids=b)·id 모양이 아니면 400", () => {
    for (const value of [undefined, "", "  ", ",,", ["a", "b"], "a b", "../x", "x".repeat(65)]) fails(value);
  });

  it(`${LIKE_IDS_MAX}개까지 통과, 하나 더면 400`, () => {
    const ids = Array.from({ length: LIKE_IDS_MAX + 1 }, (_, i) => `p${i}`);
    expect(parseLikeIds(ids.slice(0, LIKE_IDS_MAX).join(","))).toHaveLength(LIKE_IDS_MAX);
    fails(ids.join(","));
  });
});

describe("공감·댓글 수 응답", () => {
  it("보낸 순서대로, 줄이 없는 id(없는 글·못 읽는 글)는 뺀다, liked는 1만 true", () => {
    const rows = [
      { id: "a", like_count: 2, liked: 0, comment_count: 5, bookmarked: 1 },
      { id: "c", like_count: 0, liked: 1, comment_count: 0 },
    ];
    expect(toPostCounts(["c", "b", "a"], rows)).toEqual({
      items: [
        { postId: "c", likeCount: 0, liked: true, commentCount: 0, bookmarked: false },
        { postId: "a", likeCount: 2, liked: false, commentCount: 5, bookmarked: true },
      ],
    });
  });

  it("공감을 막은 글은 403 문구", () => {
    expect(likesClosed()).toMatchObject({ status: 403, message: "공감을 허용하지 않은 글이에요." });
  });
});
