// 글 태그 입력 검사와 태그 목록 정렬·주소 값 (button_action.md 1-3 "태그").
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { TAGS_PER_POST_MAX, TAG_LENGTH_MAX, Tags, parseBlogUserId, parseTagSort } from "../src/routes/tags-schema";

/** The messages of the 400 answer, or [] when the tags pass. */
const messagesOf = (tags: unknown): string[] => {
  try {
    parseInput(Tags, tags);
    return [];
  } catch (error) {
    if (error instanceof ApiError) return (error.extra?.fields as { message: string }[]).map((f) => f.message);
    throw error;
  }
};

const statusOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};

describe("태그 입력", () => {
  it("앞의 #와 앞뒤 공백을 지우고, 같은 태그는 처음 순서대로 하나만 남긴다", () => {
    expect(parseInput(Tags, ["#여행", " 제주 ", "##맛집", "여행", "제주"])).toEqual(["여행", "제주", "맛집"]);
    expect(parseInput(Tags, [])).toEqual([]);
  });

  it("30개까지 받고 31개는 400", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `태그${i}`);
    expect(parseInput(Tags, many(TAGS_PER_POST_MAX))).toHaveLength(TAGS_PER_POST_MAX);
    expect(messagesOf(many(TAGS_PER_POST_MAX + 1))).toEqual([`태그는 ${TAGS_PER_POST_MAX}개까지 넣을 수 있어요.`]);
  });

  it("한 개는 1~30자: 30자는 통과, 31자·빈 태그·#만 있는 태그는 400", () => {
    expect(parseInput(Tags, ["가".repeat(TAG_LENGTH_MAX)])).toEqual(["가".repeat(TAG_LENGTH_MAX)]);
    expect(messagesOf(["가".repeat(TAG_LENGTH_MAX + 1)])).toEqual([`태그는 ${TAG_LENGTH_MAX}자까지 쓸 수 있어요.`]);
    expect(messagesOf(["  "])).toEqual(["빈 태그는 넣을 수 없어요."]);
    expect(messagesOf(["###"])).toEqual(["빈 태그는 넣을 수 없어요."]);
  });

  it("태그 안의 띄어쓰기·쉼표·#는 400(화면이 나누지 않은 값)", () => {
    for (const bad of ["제주 여행", "제주,여행", "제주#여행", "제주\t여행"]) {
      expect(messagesOf([bad])).toEqual(["태그에는 띄어쓰기·쉼표·#를 쓸 수 없어요."]);
    }
  });

  it("목록이 아니거나 글자가 아닌 태그는 400과 한국어 문구", () => {
    expect(messagesOf("여행,제주")).toEqual(["태그는 목록으로 보내 주세요."]);
    expect(messagesOf([1])).toEqual(["태그를 글자로 보내 주세요."]);
  });
});

describe("태그 목록 주소 값", () => {
  it("sort는 없으면 popular, popular·name만 받고 나머지는 400", () => {
    expect(parseTagSort(undefined)).toBe("popular");
    expect(parseTagSort("popular")).toBe("popular");
    expect(parseTagSort("name")).toBe("name");
    for (const bad of ["random", "", ["name"]]) expect(statusOf(() => parseTagSort(bad))).toBe(400);
  });

  it("사용자 id는 영문·숫자·-·_ 1~64자, 아니면 400", () => {
    expect(parseBlogUserId("u1")).toBe("u1");
    expect(parseBlogUserId("a".repeat(64))).toBe("a".repeat(64));
    for (const bad of ["", "a".repeat(65), "u 1", "../x"]) expect(statusOf(() => parseBlogUserId(bad))).toBe(400);
  });
});
