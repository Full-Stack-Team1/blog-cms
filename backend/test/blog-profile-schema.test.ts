// 블로그 프로필 입력 검사·기본 블로그 이름·보낸 칸만 바꾸기 (명세 (2)-필수1 "프로필 수정", #108).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { NICKNAME_MAX, NICKNAME_MIN } from "../src/routes/auth-schema";
import {
  BlogProfilePatch,
  INTRO_MAX,
  TITLE_MAX,
  applyPatch,
  defaultTitle,
  toBlogProfile,
  toMyBlogProfile,
  type ProfileRow,
} from "../src/routes/blog-profile-schema";

const parse = (body: unknown) => parseInput(BlogProfilePatch, body);
const refused = (body: unknown) => {
  try {
    parse(body);
  } catch (error) {
    return error instanceof ApiError && error.status === 400;
  }
  return false;
};

const fresh: ProfileRow = { id: "u1", nickname: "하나", title: null, intro: null, revision: null };
const saved: ProfileRow = { id: "u1", nickname: "하나", title: "하나의 기록", intro: "안녕하세요", revision: 3 };

describe("BlogProfilePatch", () => {
  it("trims and accepts each box alone", () => {
    expect(parse({ title: "  내 블로그  " })).toEqual({ title: "내 블로그" });
    expect(parse({ nickname: " 하나 " })).toEqual({ nickname: "하나" });
    expect(parse({ intro: "  소개  " })).toEqual({ intro: "소개" });
  });

  it("checks the blog name 1–25 characters, emoji as one", () => {
    expect(parse({ title: "가".repeat(TITLE_MAX) }).title).toHaveLength(TITLE_MAX);
    expect(parse({ title: "😀".repeat(TITLE_MAX) }).title).toBe("😀".repeat(TITLE_MAX));
    expect(refused({ title: "가".repeat(TITLE_MAX + 1) })).toBe(true);
    expect(refused({ title: "" })).toBe(true);
    expect(refused({ title: "   " })).toBe(true);
  });

  it("uses the sign-up nickname rule (2–10)", () => {
    expect(parse({ nickname: "가".repeat(NICKNAME_MIN) }).nickname).toBe("가".repeat(NICKNAME_MIN));
    expect(parse({ nickname: "가".repeat(NICKNAME_MAX) }).nickname).toBe("가".repeat(NICKNAME_MAX));
    expect(refused({ nickname: "가" })).toBe(true);
    expect(refused({ nickname: "가".repeat(NICKNAME_MAX + 1) })).toBe(true);
    expect(refused({ nickname: "    " })).toBe(true);
  });

  it("allows an empty intro up to 200 characters", () => {
    expect(parse({ intro: "" })).toEqual({ intro: "" });
    expect(parse({ intro: "가".repeat(INTRO_MAX) }).intro).toHaveLength(INTRO_MAX);
    expect(parse({ intro: "😀".repeat(INTRO_MAX) }).intro).toBe("😀".repeat(INTRO_MAX));
    expect(refused({ intro: "가".repeat(INTRO_MAX + 1) })).toBe(true);
  });

  it("refuses an empty body, unknown boxes and non-text values", () => {
    expect(refused({})).toBe(true);
    expect(refused({ title: "a", theme: "dark" })).toBe(true);
    expect(refused({ title: 1 })).toBe(true);
    expect(refused({ intro: null })).toBe(true);
    expect(refused(null)).toBe(true);
  });
});

describe("profile answers", () => {
  it("names a blog never named after the nickname", () => {
    expect(defaultTitle("하나")).toBe("하나님의 블로그");
    expect(defaultTitle(null)).toBeNull();
    expect(toBlogProfile(fresh)).toEqual({ userId: "u1", title: "하나님의 블로그", nickname: "하나", intro: "" });
    expect(toBlogProfile({ ...fresh, nickname: null }).title).toBeNull();
  });

  it("tells the edit screen whether the name is saved", () => {
    expect(toMyBlogProfile(fresh).titleSaved).toBe(false);
    expect(toMyBlogProfile(saved)).toEqual({ userId: "u1", title: "하나의 기록", nickname: "하나", intro: "안녕하세요", titleSaved: true });
  });
});

describe("applyPatch", () => {
  it("changes only the boxes sent", () => {
    expect(applyPatch(saved, { intro: "" })).toEqual({ ...saved, intro: "" });
    expect(applyPatch(saved, { nickname: "두리" })).toEqual({ ...saved, nickname: "두리" });
    expect(applyPatch(fresh, { title: "새 이름" })).toEqual({ ...fresh, title: "새 이름" });
  });
});
