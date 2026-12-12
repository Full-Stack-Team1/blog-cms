// 블로그 꾸미기·설정 입력 검사와 기본값·합치기 (button_action.md 8-13, 8-15).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  DEFAULT_SETTINGS, LIMITS, LinksBody, MenuBody, SettingsPatch, SidebarModulesBody, applyPatch, isPluginId, withDefaults, type SavedSettings,
} from "../src/routes/blog-settings-schema";

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe("PATCH /api/blog/settings 입력", () => {
  it("화면의 선택지 값은 받고, 일부 칸만 보내도 된다", () => {
    expect(ok(SettingsPatch, { sidebar: { posts: 10, tagOrder: "인기순" } })).toBe(true);
    expect(ok(SettingsPatch, { font: { font: "나눔명조", size: "19" }, share: { ccl: "사용" } })).toBe(true);
    expect(ok(SettingsPatch, { contents: { defaultState: "보호" }, mobile: { autoLink: "사용하지 않습니다." } })).toBe(true);
    expect(ok(SettingsPatch, { timezone: "UTC" })).toBe(true);
  });

  it("빈 요청·모르는 칸·선택지에 없는 값·범위 밖 숫자·모르는 시간대는 받지 않는다", () => {
    for (const bad of [
      {},
      { address: "abc" },
      { sidebar: { unknown: 1 } },
      { font: { size: "14" } },
      { share: { ccl: "yes" } },
      { sidebar: { posts: 0 } },
      { sidebar: { posts: LIMITS.moduleCount + 1 } },
      { sidebar: { posts: 1.5 } },
      { timezone: "Mars/Base" },
    ]) {
      expect(ok(SettingsPatch, bad)).toBe(false);
    }
  });
});

describe("사이드바·메뉴·링크 입력", () => {
  it("사이드바는 아는 모듈만, 한 번씩만", () => {
    expect(ok(SidebarModulesBody, { modules: ["프로필", "태그"] })).toBe(true);
    expect(ok(SidebarModulesBody, { modules: [] })).toBe(true);
    expect(ok(SidebarModulesBody, { modules: ["프로필", "프로필"] })).toBe(false);
    expect(ok(SidebarModulesBody, { modules: ["광고"] })).toBe(false);
  });

  it("메뉴 이름은 비어 있거나 너무 길면 안 된다", () => {
    expect(ok(MenuBody, { items: ["홈", "방명록"] })).toBe(true);
    expect(ok(MenuBody, { items: ["  "] })).toBe(false);
    expect(ok(MenuBody, { items: ["가".repeat(LIMITS.menuName + 1)] })).toBe(false);
  });

  it("링크는 http·https 주소만, 100개까지", () => {
    const link = (url: string) => ({ url, name: "링크" });
    expect(ok(LinksBody, { items: [link("https://example.com"), link("http://example.com/a?b=1")] })).toBe(true);
    for (const url of ["javascript:alert(1)", "ftp://example.com", "example.com", "data:text/html,hi"]) {
      expect(ok(LinksBody, { items: [link(url)] })).toBe(false);
    }
    expect(ok(LinksBody, { items: Array.from({ length: LIMITS.links }, () => link("https://a.com")) })).toBe(true);
    expect(ok(LinksBody, { items: Array.from({ length: LIMITS.links + 1 }, () => link("https://a.com")) })).toBe(false);
    expect(ok(LinksBody, { items: [{ url: "https://a.com", name: "" }] })).toBe(false);
  });

  it("플러그인은 화면에 있는 것만", () => {
    expect(isPluginId("drag")).toBe(true);
    expect(isPluginId("analytics")).toBe(false);
  });
});

describe("기본값과 합치기", () => {
  it("저장한 적이 없으면 화면의 처음 값이다", () => {
    expect(withDefaults(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("예전에 저장한 문서에 없는 칸은 처음 값으로 채운다", () => {
    const saved = withDefaults({ menu: ["홈"], sidebar: { ...DEFAULT_SETTINGS.sidebar, posts: 9 } });
    expect(saved.menu).toEqual(["홈"]);
    expect(saved.sidebar.posts).toBe(9);
    expect(saved.font).toEqual(DEFAULT_SETTINGS.font);
  });

  it("PATCH는 보낸 칸만 바꾸고 나머지는 그대로 둔다", () => {
    const next = applyPatch(DEFAULT_SETTINGS, { sidebar: { tags: 40 }, timezone: "Asia/Tokyo" });
    expect(next.sidebar).toEqual({ ...DEFAULT_SETTINGS.sidebar, tags: 40 });
    expect(next.timezone).toBe("Asia/Tokyo");
    expect(next.menu).toEqual(DEFAULT_SETTINGS.menu);
    expect(next.font).toEqual(DEFAULT_SETTINGS.font);
  });

  it("대표글: 3개까지, 같은 글 두 번 안 됨, 보내면 통째로 바뀐다(유저 시나리오 B 홈편집 문제 1)", () => {
    const ids = ["0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", "0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c"];
    expect(SettingsPatch.safeParse({ featured: ids }).success).toBe(true);
    expect(SettingsPatch.safeParse({ featured: [...ids, ids[0]] }).success).toBe(false);
    expect(SettingsPatch.safeParse({ featured: [...ids, "a", "b"] }).success).toBe(false);
    expect(SettingsPatch.safeParse({ featured: ["<script>"] }).success).toBe(false);
    const next = applyPatch(DEFAULT_SETTINGS, { featured: ids });
    expect(next.featured).toEqual(ids);
    expect(applyPatch(next, { timezone: "UTC" }).featured).toEqual(ids);
    expect(withDefaults(null).featured).toEqual([]);
  });

  it("CCL은 두 화면 중 어디서 저장해도 둘 다 바뀐다(유저 시나리오 B 서체·공유 문제 2)", () => {
    const fromShare = applyPatch(DEFAULT_SETTINGS, { share: { ccl: "사용" } });
    expect([fromShare.share.ccl, fromShare.contents.ccl]).toEqual(["사용", "표시합니다"]);
    const fromContents = applyPatch(fromShare, { contents: { ccl: "표시하지 않습니다" } });
    expect([fromContents.share.ccl, fromContents.contents.ccl]).toEqual(["사용 안 함", "표시하지 않습니다"]);
    const other = applyPatch(fromShare, { share: { source: "사용 안 함" } });
    expect([other.share.ccl, other.contents.ccl, other.share.source]).toEqual(["사용", "표시합니다", "사용 안 함"]);
  });
});

describe("다른 담당의 설정 칸 보존 (리뷰 #51 의견 1)", () => {
  it("모르는 칸(address 등)은 기본값을 채울 때 그대로 남는다", () => {
    // comments became a known section in #329; an old key inside it (login) is still kept, and missing ones are filled.
    const saved = withDefaults({ address: { city: "서울" }, comments: { login: "로그인한 사용자만" }, menu: ["홈"] } as unknown as SavedSettings);
    expect(saved.address).toEqual({ city: "서울" });
    expect(saved.comments).toEqual({ spamToTrash: true, commentAudience: "public", guestbookAudience: "public", login: "로그인한 사용자만" });
    expect(saved.menu).toEqual(["홈"]);
    expect(saved.font).toEqual(DEFAULT_SETTINGS.font);
  });

  it("PATCH로 내 칸을 바꿔도 모르는 칸은 남는다", () => {
    const next = applyPatch(withDefaults({ address: { city: "서울" } }), { font: { size: "19" } });
    expect(next.font.size).toBe("19");
    expect(next.address).toEqual({ city: "서울" });
  });
});

describe("카테고리 설정 (#100, 8-13)", () => {
  it("저장한 적 없거나 일부만 저장했으면 나머지는 화면 기본값", () => {
    expect(withDefaults(null).category).toEqual({ nameLength: 27, showCount: true, showNew: true, newDays: 3 });
    expect(withDefaults({ category: { newDays: 5 } } as SavedSettings).category).toEqual({ nameLength: 27, showCount: true, showNew: true, newDays: 5 });
  });

  it("PATCH는 보낸 칸만 바꾸고 다른 칸은 남긴다", () => {
    const patch = parseInput(SettingsPatch, { category: { showNew: false } });
    const next = applyPatch(withDefaults({ category: { newDays: 7 } } as SavedSettings), patch);
    expect(next.category).toEqual({ nameLength: 27, showCount: true, showNew: false, newDays: 7 });
  });

  it("새 글 기간은 1~7일 정수, 이름 글자 수는 1~40", () => {
    expect(() => parseInput(SettingsPatch, { category: { newDays: 1 } })).not.toThrow();
    expect(() => parseInput(SettingsPatch, { category: { newDays: 7, nameLength: 40 } })).not.toThrow();
    for (const bad of [{ newDays: 0 }, { newDays: 8 }, { newDays: 1.5 }, { nameLength: 41 }, { showNew: "yes" }, { color: "red" }]) {
      expect(() => parseInput(SettingsPatch, { category: bad })).toThrow();
    }
  });
});

describe("화면에 갈 오류 문구는 한국어 (리뷰 #55 의견 2)", () => {
  const messagesOf = (schema: Parameters<typeof parseInput>[0], input: unknown) => {
    try {
      parseInput(schema, input);
    } catch (error) {
      if (error instanceof ApiError) return (error.extra?.fields as { message: string }[]).map((f) => f.message);
      throw error;
    }
    throw new Error("오류가 나지 않았다");
  };

  it("모르는 칸 하나만 보내면 그 칸의 문구만 나오고, 빈 요청에만 '하나 이상' 문구가 나온다 (리뷰 #51 ②)", () => {
    const empty = "바꿀 설정을 하나 이상 보내 주세요.";
    expect(messagesOf(SettingsPatch, { address: "x" })).not.toContain(empty);
    expect(messagesOf(SettingsPatch, { address: "x" })).toHaveLength(1);
    expect(messagesOf(SettingsPatch, {})).toEqual([empty]);
  });

  it("범위 밖 숫자·선택지에 없는 값·모르는 칸·너무 긴 글자·너무 많은 개수 모두 한글 문구", () => {
    const cases: [Parameters<typeof parseInput>[0], unknown][] = [
      [SettingsPatch, { sidebar: { posts: 0, tags: LIMITS.tags + 1, comments: 1.5, notices: "5" } }],
      [SettingsPatch, { font: { size: "14", font: "궁서" }, share: { ccl: "yes" }, address: "x" }],
      [MenuBody, { items: ["가".repeat(LIMITS.menuName + 1)] }],
      [MenuBody, { items: Array.from({ length: LIMITS.menuItems + 1 }, () => "메뉴") }],
      [LinksBody, { items: [{ url: "https://a.com/" + "a".repeat(LIMITS.linkUrl), name: "가".repeat(LIMITS.linkName + 1) }] }],
      [SidebarModulesBody, { modules: ["광고"] }],
    ];
    for (const [schema, input] of cases) {
      for (const message of messagesOf(schema, input)) expect(message).toMatch(/[가-힣]/);
    }
  });
});

describe("댓글 설정 (#329, 8-13·8-15)", () => {
  it("저장한 적 없으면 스팸 휴지통 켬·전체공개, 일부만 저장했으면 나머지는 처음 값", () => {
    expect(withDefaults(null).comments).toEqual({ spamToTrash: true, commentAudience: "public", guestbookAudience: "public" });
    expect(withDefaults({ comments: { commentAudience: "none" } } as SavedSettings).comments).toEqual({ spamToTrash: true, commentAudience: "none", guestbookAudience: "public" });
  });
  it("PATCH는 보낸 칸만 바꾸고 다른 칸은 남긴다", () => {
    const next = applyPatch(withDefaults({ comments: { commentAudience: "mutual" } } as SavedSettings), parseInput(SettingsPatch, { comments: { spamToTrash: false } }));
    expect(next.comments).toEqual({ spamToTrash: false, commentAudience: "mutual", guestbookAudience: "public" });
    expect(applyPatch(next, parseInput(SettingsPatch, { comments: { guestbookAudience: "none" } })).comments.guestbookAudience).toBe("none");
  });
  it("네 가지 값과 참거짓만, login 칸·화면 글자는 400", () => {
    for (const audience of ["public", "neighbor", "mutual", "none"]) expect(ok(SettingsPatch, { comments: { commentAudience: audience } })).toBe(true);
    expect(ok(SettingsPatch, { comments: { spamToTrash: true, commentAudience: "none" } })).toBe(true);
    for (const audience of ["public", "neighbor", "mutual", "none"]) expect(ok(SettingsPatch, { comments: { guestbookAudience: audience } })).toBe(true);
    expect(ok(SettingsPatch, { comments: { guestbookAudience: "everyone" } })).toBe(false);
    for (const bad of [{ commentAudience: "전체공개" }, { commentAudience: "PUBLIC" }, { commentAudience: null }, { spamToTrash: "사용" }, { spamToTrash: 1 }, { login: "로그인한 사용자만" }]) {
      expect(ok(SettingsPatch, { comments: bad })).toBe(false);
    }
    expect(ok(SettingsPatch, { comments: {} })).toBe(true);
  });
});
