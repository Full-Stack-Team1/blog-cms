// 블로그 프로필 입력 검사·기본 블로그 이름·보낸 칸만 바꾸기 (명세 (2)-필수1 "프로필 수정", #108).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { NICKNAME_MAX, NICKNAME_MIN } from "../src/routes/auth-schema";
import { cleanupSql } from "../src/media-cleanup";
import { resetStatements } from "../src/routes/blog-reset-schema";
import {
  BlogProfilePatch,
  INTRO_MAX,
  PHOTO_SELECT,
  TITLE_MAX,
  USED_BY_PROFILE,
  applyPatch,
  defaultTitle,
  sentPhotoIds,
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

const noPhotos = { image: null, cover: null, icon: null, favicon: null };
const fresh: ProfileRow = { id: "u1", nickname: "하나", title: null, intro: null, revision: null, ...noPhotos };
const saved: ProfileRow = { id: "u1", nickname: "하나", title: "하나의 기록", intro: "안녕하세요", revision: 3, ...noPhotos };
const P1 = "0b8c2a4e-5f6d-4e7a-9b1c-2d3e4f5a6b7c";
const P2 = "1c9d3b5f-6a7e-4f8b-8c2d-3e4f5a6b7c8d";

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

  it("photo boxes (#376): a media id or null, each alone", () => {
    expect(parse({ image: P1 })).toEqual({ image: P1 });
    expect(parse({ cover: null, icon: P1, favicon: P2 })).toEqual({ cover: null, icon: P1, favicon: P2 });
    for (const bad of ["abc", "", P1.toUpperCase(), ` ${P1}`, 1, true, {}, [P1]]) {
      expect(refused({ image: bad }), JSON.stringify(bad)).toBe(true);
    }
    expect(refused({ avatar: P1 })).toBe(true);
  });

  it("the 400 for a malformed photo id names the box and the shape", () => {
    let fields: unknown;
    try {
      parse({ cover: "abc" });
    } catch (error) {
      fields = (error as ApiError).extra?.fields;
    }
    expect(fields).toEqual([{ path: "cover", message: "사진 id 형식이 맞지 않아요." }]);
  });
});

describe("profile photos (#376)", () => {
  it("checks each sent id once, never null", () => {
    expect(sentPhotoIds({ image: P1, cover: P1, icon: null, favicon: P2 })).toEqual([P1, P2]);
    expect(sentPhotoIds({ title: "a", image: null })).toEqual([]);
  });
  it("reads the four columns under the answer's names", () => {
    expect(PHOTO_SELECT).toBe(
      "p.avatar_media_id AS image, p.cover_media_id AS cover, p.icon_media_id AS icon, p.favicon_media_id AS favicon",
    );
  });
  it("USED_OUTSIDE_POSTS: one EXISTS per column, and the clean-up job uses it in all three statements", () => {
    for (const column of ["avatar_media_id", "cover_media_id", "icon_media_id", "favicon_media_id"]) {
      expect(USED_BY_PROFILE).toContain(`EXISTS (SELECT 1 FROM blog_profiles bp WHERE bp.${column} = m.id)`);
    }
    // 식 전체를 괄호로: AND로 붙여 써도 OR가 새지 않게(#376 정민성 리뷰)
    expect(USED_BY_PROFILE.startsWith("(EXISTS ") && USED_BY_PROFILE.endsWith(")")).toBe(true);
    expect(USED_BY_PROFILE.split(" OR ")).toHaveLength(4);
    const sql = cleanupSql(USED_BY_PROFILE);
    for (const s of [sql.clearMark, sql.mark, sql.deleteExpired]) expect(s).toContain(`NOT (${USED_BY_PROFILE})`);
  });
  it("blog reset empties the four boxes before deleting my media", () => {
    const list = resetStatements(new Set());
    const empty = list.findIndex((s) => s.startsWith("UPDATE blog_profiles SET avatar_media_id = NULL"));
    expect(empty).toBeGreaterThan(-1);
    expect(empty).toBeLessThan(list.indexOf("DELETE FROM media WHERE owner_id = ?1"));
    expect(list[empty]).toContain("favicon_media_id = NULL WHERE user_id = ?1");
  });
});

describe("profile answers", () => {
  it("names a blog never named after the nickname", () => {
    expect(defaultTitle("하나")).toBe("하나님의 블로그");
    expect(defaultTitle(null)).toBeNull();
    expect(toBlogProfile(fresh)).toEqual({ userId: "u1", title: "하나님의 블로그", nickname: "하나", intro: "", ...noPhotos });
    expect(toBlogProfile({ ...fresh, nickname: null }).title).toBeNull();
  });

  it("tells the edit screen whether the name is saved", () => {
    expect(toMyBlogProfile(fresh).titleSaved).toBe(false);
    expect(toMyBlogProfile(saved)).toEqual({ userId: "u1", title: "하나의 기록", nickname: "하나", intro: "안녕하세요", ...noPhotos, titleSaved: true });
    expect(toBlogProfile({ ...saved, image: P1, favicon: P2 })).toMatchObject({ image: P1, cover: null, icon: null, favicon: P2 });
  });
});

describe("applyPatch", () => {
  it("changes only the boxes sent", () => {
    expect(applyPatch(saved, { intro: "" })).toEqual({ ...saved, intro: "" });
    expect(applyPatch(saved, { nickname: "두리" })).toEqual({ ...saved, nickname: "두리" });
    expect(applyPatch(fresh, { title: "새 이름" })).toEqual({ ...fresh, title: "새 이름" });
    const withPhotos = { ...saved, image: P1, cover: P2 };
    expect(applyPatch(withPhotos, { image: null })).toEqual({ ...withPhotos, image: null });
    expect(applyPatch(withPhotos, { icon: P1 })).toEqual({ ...withPhotos, icon: P1 });
    expect(applyPatch(withPhotos, { intro: "x" })).toEqual({ ...withPhotos, intro: "x" });
  });
});
