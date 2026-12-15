// 블로그 프로필 입력 검사·기본 블로그 이름·보낸 칸만 바꾸기 (명세 (2)-필수1 "프로필 수정", #108).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { NICKNAME_MAX, NICKNAME_MIN } from "../src/routes/auth-schema";
import { cleanupSql } from "../src/media-cleanup";
import { resetStatements } from "../src/routes/blog-reset-schema";
import { readSidebarLayout } from "../src/routes/blog-profile-schema";
import {
  BlogProfilePatch,
  HOME_SELECT,
  INFO_SELECT,
  INTRO_MAX,
  PHOTO_SELECT,
  TITLE_MAX,
  checkPhone,
  readCategoryDisplay,
  readContentShare,
  readSections,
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
/** #390 columns as a user with no blog_profiles row reads them (LEFT JOIN). */
const noHome = { phone: null, phonePublic: null, sections: null, defaultView: null, neighborCount: 0, settings: null };
const fresh: ProfileRow = { id: "u1", nickname: "하나", title: null, intro: null, revision: null, ...noPhotos, ...noHome };
const saved: ProfileRow = {
  id: "u1", nickname: "하나", title: "하나의 기록", intro: "안녕하세요", revision: 3, ...noPhotos,
  phone: null, phonePublic: 0, sections: null, defaultView: "card", neighborCount: 0, settings: null,
};
/** What the answer shows for #390 boxes never saved. */
const ALL_SHOWN = [{ key: "intro", visible: true }, { key: "popular", visible: true }];
const homeAnswer = { phone: null, sections: ALL_SHOWN, defaultView: "card", neighborCount: 0, categoryDisplay: { nameLength: 27, showCount: true }, contentShare: { noRightClick: false, source: true, ccl: false, paragraphSpace: false }, featuredPostIds: [], sidebarLayout: readSidebarLayout(null) };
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
    expect(toBlogProfile(fresh)).toEqual({ userId: "u1", title: "하나님의 블로그", nickname: "하나", intro: "", ...noPhotos, ...homeAnswer });
    expect(toBlogProfile({ ...fresh, nickname: null }).title).toBeNull();
  });

  it("tells the edit screen whether the name is saved", () => {
    expect(toMyBlogProfile(fresh).titleSaved).toBe(false);
    expect(toMyBlogProfile(saved)).toEqual({
      userId: "u1", title: "하나의 기록", nickname: "하나", intro: "안녕하세요", ...noPhotos, ...homeAnswer, titleSaved: true, phonePublic: false,
    });
    expect(toBlogProfile({ ...saved, image: P1, favicon: P2 })).toMatchObject({ image: P1, cover: null, icon: null, favicon: P2 });
  });
});

describe("applyPatch", () => {
  it("changes only the boxes sent", () => {
    expect(applyPatch(saved, { intro: "" })).toEqual({ ...saved, intro: "" });
    expect(applyPatch(saved, { nickname: "두리" })).toEqual({ ...saved, nickname: "두리" });
    // A first save also writes the #390 defaults (not public, card).
    expect(applyPatch(fresh, { title: "새 이름" })).toEqual({ ...fresh, title: "새 이름", phonePublic: 0, defaultView: "card" });
    const withPhotos = { ...saved, image: P1, cover: P2 };
    expect(applyPatch(withPhotos, { image: null })).toEqual({ ...withPhotos, image: null });
    expect(applyPatch(withPhotos, { icon: P1 })).toEqual({ ...withPhotos, icon: P1 });
    expect(applyPatch(withPhotos, { intro: "x" })).toEqual({ ...withPhotos, intro: "x" });
  });
});

describe("홈편집 전화번호·영역·기본 보기 (#390)", () => {
  const PHONE = "010-1234-5678";
  const withPhone: ProfileRow = { ...saved, phone: PHONE, phonePublic: 0 };

  it("phone: digits, '-', spaces and a leading '+', 8–15 digits, up to 20 characters, trimmed and kept as typed", () => {
    expect(parse({ phone: ` ${PHONE} `, phoneConsent: true })).toEqual({ phone: PHONE, phoneConsent: true });
    for (const good of ["12345678", "1".repeat(15), "+82 10-1234-5678", "+82 10 1234 5678 9", "02 123 4567"]) {
      expect(refused({ phone: good, phoneConsent: true }), good).toBe(false);
    }
    expect("+82 10 1234 5678 9".length).toBe(18);
    expect(refused({ phone: "1-2-3-4-5-6-7-8-9-0-1", phoneConsent: true }), "21 characters").toBe(true);
    for (const bad of ["1234567", "1".repeat(16), "010-1234-567a", "010.1234.5678", "82+10", "++8210123456", "", "   ", 1012345678, true]) {
      expect(refused({ phone: bad, phoneConsent: true }), JSON.stringify(bad)).toBe(true);
    }
    expect(parse({ phone: null })).toEqual({ phone: null });
  });

  it("the phone format 400 names the box", () => {
    let fields: unknown;
    try {
      parse({ phone: "abc" });
    } catch (error) {
      fields = (error as ApiError).extra?.fields;
    }
    expect(fields).toEqual([{ path: "phone", message: "전화번호 형식이 맞지 않아요." }]);
  });

  it("phoneConsent and phonePublic are booleans; phoneConsent alone changes nothing", () => {
    expect(refused({ phoneConsent: true })).toBe(true);
    expect(refused({ phonePublic: "true" })).toBe(true);
    expect(refused({ phoneConsent: "yes", phone: PHONE })).toBe(true);
    expect(parse({ phonePublic: false })).toEqual({ phonePublic: false });
  });

  it("checkPhone: saving a phone needs phoneConsent: true, making it public needs a phone", () => {
    const run = (body: unknown, row: ProfileRow) => {
      const patch = parse(body);
      try {
        checkPhone(patch, applyPatch(row, patch));
      } catch (error) {
        return (error as ApiError).message;
      }
      return "ok";
    };
    const consent = "전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요.";
    expect(run({ phone: PHONE }, saved)).toBe(consent);
    expect(run({ phone: PHONE, phoneConsent: false }, saved)).toBe(consent);
    expect(run({ phone: PHONE, phoneConsent: true }, saved)).toBe("ok");
    expect(run({ phone: null }, withPhone)).toBe("ok");
    expect(run({ phonePublic: true }, saved)).toBe("저장된 전화번호가 없어요.");
    expect(run({ phonePublic: true, phone: null }, withPhone)).toBe("저장된 전화번호가 없어요.");
    expect(run({ phonePublic: true }, withPhone)).toBe("ok");
    expect(run({ phonePublic: true, phone: PHONE, phoneConsent: true }, saved)).toBe("ok");
    expect(run({ phonePublic: false }, saved)).toBe("ok");
  });

  it("deleting the phone turns public off; other boxes keep the phone", () => {
    const shown = { ...withPhone, phonePublic: 1 };
    expect(applyPatch(shown, { phone: null })).toMatchObject({ phone: null, phonePublic: 0 });
    expect(applyPatch(shown, { intro: "x" })).toMatchObject({ phone: PHONE, phonePublic: 1 });
    expect(applyPatch(withPhone, { phonePublic: true })).toMatchObject({ phone: PHONE, phonePublic: 1 });
  });

  it("others see the phone only when public and the intro section is shown; I always see mine", () => {
    const hideIntro = JSON.stringify([{ key: "intro", visible: false }, { key: "popular", visible: true }]);
    expect(toBlogProfile(withPhone).phone).toBeNull();
    expect(toBlogProfile({ ...withPhone, phonePublic: 1 }).phone).toBe(PHONE);
    expect(toBlogProfile({ ...withPhone, phonePublic: 1, sections: hideIntro }).phone).toBeNull();
    expect(toMyBlogProfile(withPhone)).toMatchObject({ phone: PHONE, phonePublic: false });
    expect(toMyBlogProfile({ ...withPhone, phonePublic: 1, sections: hideIntro })).toMatchObject({ phone: PHONE, phonePublic: true });
    expect("phonePublic" in toBlogProfile(withPhone)).toBe(false);
  });

  it("sections: only the sections sent change, answer always lists both in order", () => {
    expect(parse({ sections: [{ key: "popular", visible: false }] })).toEqual({ sections: [{ key: "popular", visible: false }] });
    const once = applyPatch(saved, { sections: [{ key: "popular", visible: false }] });
    expect(readSections(once.sections)).toEqual([{ key: "intro", visible: true }, { key: "popular", visible: false }]);
    const twice = applyPatch(once, { sections: [{ key: "intro", visible: false }] });
    expect(readSections(twice.sections)).toEqual([{ key: "intro", visible: false }, { key: "popular", visible: false }]);
    expect(toBlogProfile(twice).sections).toEqual([{ key: "intro", visible: false }, { key: "popular", visible: false }]);
    expect(readSections(null)).toEqual(ALL_SHOWN);
    expect(readSections("not json")).toEqual(ALL_SHOWN);
  });

  it("sections: refuses duplicates, unknown keys, an empty list and non-boolean visible", () => {
    for (const bad of [
      [],
      [{ key: "intro", visible: true }, { key: "intro", visible: false }],
      [{ key: "address", visible: true }],
      [{ key: "intro", visible: "false" }],
      [{ key: "intro" }],
      [{ key: "intro", visible: true, order: 1 }],
      { key: "intro", visible: true },
      null,
    ]) {
      expect(refused({ sections: bad }), JSON.stringify(bad)).toBe(true);
    }
  });

  it("defaultView: grid·list·card, card until saved", () => {
    for (const view of ["grid", "list", "card"]) expect(parse({ defaultView: view })).toEqual({ defaultView: view });
    for (const bad of ["table", "Card", "", null, 1]) expect(refused({ defaultView: bad }), JSON.stringify(bad)).toBe(true);
    expect(toBlogProfile(fresh).defaultView).toBe("card");
    expect(toBlogProfile(applyPatch(saved, { defaultView: "grid" })).defaultView).toBe("grid");
  });

  it("refuses address and coverStyle (removed 2026-12-11)", () => {
    expect(refused({ address: "서울" })).toBe(true);
    expect(refused({ coverStyle: "a" })).toBe(true);
  });

  it("reads the #390 columns under the answer's names", () => {
    expect(HOME_SELECT).toBe("p.phone, p.phone_public AS phonePublic, p.sections, p.default_view AS defaultView");
  });
});

describe("블로그 정보: 이웃 수·카테고리 표시 설정 (#400)", () => {
  it("counts the people who added the owner and reads both from the profile statement", () => {
    expect(INFO_SELECT).toContain("(SELECT count(*) FROM neighbors n WHERE n.target_id = u.id) AS neighborCount");
    expect(INFO_SELECT).toContain("(SELECT s.settings FROM blog_settings s WHERE s.user_id = u.id) AS settings");
    expect(toBlogProfile({ ...saved, neighborCount: 3 }).neighborCount).toBe(3);
    expect(toMyBlogProfile({ ...saved, neighborCount: 2 }).neighborCount).toBe(2);
  });

  it("categoryDisplay: the owner's nameLength·showCount, the settings screen's start (27, true) until saved", () => {
    expect(readCategoryDisplay(null)).toEqual({ nameLength: 27, showCount: true });
    expect(readCategoryDisplay(JSON.stringify({ category: { nameLength: 10, showCount: false, showNew: false, newDays: 1 } }))).toEqual({
      nameLength: 10,
      showCount: false,
    });
    // Only some category boxes saved, or only other sections: the rest take the start values.
    expect(readCategoryDisplay(JSON.stringify({ category: { showCount: false } }))).toEqual({ nameLength: 27, showCount: false });
    expect(readCategoryDisplay(JSON.stringify({ timezone: "UTC", comments: { spamToTrash: false } }))).toEqual({ nameLength: 27, showCount: true });
    expect(readCategoryDisplay("not json")).toEqual({ nameLength: 27, showCount: true });
    expect(toBlogProfile({ ...saved, settings: JSON.stringify({ category: { nameLength: 5 } }) }).categoryDisplay).toEqual({ nameLength: 5, showCount: true });
  });

  it("contentShare: 콘텐츠 공유 설정을 글 보기가 쓸 모양으로(유저 시나리오 B 서체·공유 문제 1)", () => {
    expect(readContentShare(null)).toEqual({ noRightClick: false, source: true, ccl: false, paragraphSpace: false });
    expect(readContentShare(JSON.stringify({ contents: { paragraphSpace: "사용합니다", ccl: "표시합니다" } }))).toMatchObject({ ccl: true, paragraphSpace: true });
    expect(readContentShare(JSON.stringify({ share: { rightClick: "사용", source: "사용 안 함", ccl: "사용" } }))).toEqual({ noRightClick: true, source: false, ccl: true, paragraphSpace: false });
    expect(readContentShare("not json")).toEqual({ noRightClick: false, source: true, ccl: false, paragraphSpace: false });
  });

  it("PATCH /api/blog cannot change them (unknown boxes)", () => {
    expect(refused({ neighborCount: 1 })).toBe(true);
    expect(refused({ categoryDisplay: { nameLength: 10, showCount: true } })).toBe(true);
  });

  it("a PATCH keeps them as read", () => {
    const row = { ...saved, neighborCount: 4, settings: JSON.stringify({ category: { nameLength: 9 } }) };
    expect(applyPatch(row, { intro: "x" })).toMatchObject({ neighborCount: 4, settings: row.settings });
  });
});
