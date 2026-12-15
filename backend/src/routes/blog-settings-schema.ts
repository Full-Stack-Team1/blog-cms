// What the 블로그 꾸미기·설정 API accepts and starts from (button_action.md 8-13, 8-15). No Workers imports, so it is unit-tested.
// Starting values and option lists are the ones the screens use (front/src/dummy/blog-manage.ts, blog-settings.ts, manage-*.tsx).
import { z } from "zod";
import type { BlogSettings } from "@api/blog-settings";

/** Every sidebar module the 사이드바 screen offers (on 사이드바 1 or unused). */
export const SIDEBAR_MODULES = [
  "프로필", "방문자 수", "검색", "카테고리", "블로그 메뉴", "링크", "공지사항", "인기 글", "태그", "최근 댓글", "최근 글", "[플러그인] 검색창",
] as const;
/** Plugins the 플러그인 screen lists. */
export const PLUGIN_IDS = ["drag", "prev", "more", "code", "captcha", "emoticon", "rightclick", "meta"] as const;
/** Fonts of the write screen (front/src/utils/post-editor-config.ts FONTS). */
export const FONTS = ["기본서체", "나눔고딕", "나눔명조", "나눔바른고딕", "나눔스퀘어", "마루부리", "다시시작해", "바른히피", "우리딸손글씨"] as const;

/** Policy limits. The screens have no limits of their own yet; these keep a saved blog page drawable. */
export const LIMITS = {
  /** 나의 링크 "n / 100" (front LINK_MAX). */
  links: 100,
  linkName: 50,
  linkUrl: 2000,
  menuItems: 30,
  menuName: 20,
  /** Items a sidebar module shows. */
  moduleCount: 50,
  /** Characters a sidebar module shows per line. */
  moduleText: 100,
  archiveMonths: 24,
  tags: 100,
} as const;

export const DEFAULT_SETTINGS: BlogSettings = {
  sidebarModules: ["프로필", "방문자 수", "검색", "카테고리", "블로그 메뉴", "링크", "공지사항", "인기 글", "태그", "최근 댓글", "최근 글"],
  sidebar: { posts: 5, postLength: 32, comments: 5, commentLength: 32, notices: 5, noticeLength: 32, archiveMonths: 5, linkLength: 30, tags: 20, tagOrder: "임의순" },
  menu: ["홈", "태그", "방명록"],
  links: [],
  plugins: {
    drag: { on: true }, prev: { on: true }, more: { on: true }, code: { on: true },
    captcha: { on: false }, emoticon: { on: false }, rightclick: { on: false }, meta: { on: false },
  },
  mobile: { autoLink: "사용합니다." },
  contents: { defaultState: "비공개", paragraphSpace: "사용하지 않습니다", ccl: "표시하지 않습니다" },
  font: { font: "나눔고딕", size: "15" },
  share: { rightClick: "사용 안 함", source: "사용", ccl: "사용 안 함" },
  timezone: "Asia/Seoul",
  // [자리] comment
  comments: {
    spamToTrash: true,
    commentAudience: "public",
    // [자리] guestbook
    guestbookAudience: "public",
  },
  // [자리] category
  category: { nameLength: 27, showCount: true, showNew: true, newDays: 3 },
  featured: [],
};

/** 대표글 at most (홈편집). */
export const FEATURED_MAX = 3;

/** A count or length on the sidebar screen: a whole number from 1 to max. */
const count = (max: number) =>
  z.number({ error: "숫자로 입력해 주세요." }).int("정수로 입력해 주세요.").min(1, "1 이상으로 입력해 주세요.").max(max, `${max} 이하로 입력해 주세요.`);
/** One of the screen's choices. */
const choice = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: "선택지에 없는 값입니다." });
const useOrNot = choice(["사용", "사용 안 함"]);

const sidebarSetting = z.strictObject({
  posts: count(LIMITS.moduleCount),
  postLength: count(LIMITS.moduleText),
  comments: count(LIMITS.moduleCount),
  commentLength: count(LIMITS.moduleText),
  notices: count(LIMITS.moduleCount),
  noticeLength: count(LIMITS.moduleText),
  archiveMonths: count(LIMITS.archiveMonths),
  linkLength: count(LIMITS.moduleText),
  tags: count(LIMITS.tags),
  tagOrder: choice(["임의순", "이름순", "인기순"]),
});

/** A time zone the runtime knows (Asia/Seoul, UTC …). */
const timezone = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "모르는 시간대입니다.");

export const SettingsPatch = z
  .strictObject({
    sidebar: sidebarSetting.partial(),
    mobile: z.strictObject({ autoLink: choice(["사용합니다.", "사용하지 않습니다."]) }).partial(),
    contents: z
      .strictObject({
        defaultState: choice(["공개", "보호", "비공개"]),
        paragraphSpace: choice(["사용합니다", "사용하지 않습니다"]),
        ccl: choice(["표시합니다", "표시하지 않습니다"]),
      })
      .partial(),
    font: z.strictObject({ font: choice(FONTS), size: choice(["11", "13", "15", "16", "19", "24"]) }).partial(),
    share: z.strictObject({ rightClick: useOrNot, source: useOrNot, ccl: useOrNot }).partial(),
    timezone,
    // 다른 담당의 설정 칸은 자기 "[자리] <영역>" 줄 바로 밑에만 쓴다(app.ts와 같은 방식, 어떤 순서로 병합해도 충돌 없음).
    // [자리] comment
    comments: z
      .strictObject({
        spamToTrash: z.boolean({ error: "사용(true)·사용 안 함(false)으로 보내 주세요." }),
        commentAudience: choice(["public", "neighbor", "mutual", "none"]),
        // [자리] guestbook
        guestbookAudience: choice(["public", "neighbor", "mutual", "none"]),
      })
      .partial(),
    // [자리] category
    category: z
      .strictObject({
        // Limits stay inside this [자리] so other areas adding to LIMITS never touch these lines (리뷰 #106 vscodereader).
        nameLength: count(40), // 카테고리명 표시 글자 수: a category name is at most 40 characters (#73 CATEGORY_NAME_MAX)
        showCount: z.boolean({ error: "표시(true)·표시 안 함(false)으로 보내 주세요." }),
        showNew: z.boolean({ error: "표시(true)·표시 안 함(false)으로 보내 주세요." }),
        newDays: count(7), // 새 글 표시 기간: the screen offers 1–7 days (front NEW_DAYS)
      })
      .partial(),
    featured: z
      .array(z.string({ error: "글 id로 보내 주세요." }).regex(/^[A-Za-z0-9_-]{1,64}$/, "글 id로 보내 주세요."), { error: "글 id 목록으로 보내 주세요." })
      .max(FEATURED_MAX, `대표글은 ${FEATURED_MAX}개까지 고를 수 있어요.`)
      .refine((ids) => new Set(ids).size === ids.length, "같은 글을 두 번 고를 수 없어요."),
  })
  .partial()
  // Only when nothing else is wrong: a body with just an unknown field gets that field's message alone (리뷰 #51 PswHp ②).
  .refine((patch) => Object.keys(patch).length > 0, {
    message: "바꿀 설정을 하나 이상 보내 주세요.",
    when: (payload) => payload.issues.length === 0,
  });

export const SidebarModulesBody = z.strictObject({
  modules: z
    .array(choice(SIDEBAR_MODULES))
    .max(SIDEBAR_MODULES.length, `모듈은 ${SIDEBAR_MODULES.length}개까지 넣을 수 있습니다.`)
    .refine((list) => new Set(list).size === list.length, "같은 모듈을 두 번 넣을 수 없습니다."),
});

export const MenuBody = z.strictObject({
  items: z
    .array(z.string().trim().min(1, "메뉴 이름을 입력해 주세요.").max(LIMITS.menuName, `메뉴 이름은 ${LIMITS.menuName}자까지 쓸 수 있습니다.`))
    .max(LIMITS.menuItems, `메뉴는 ${LIMITS.menuItems}개까지 넣을 수 있습니다.`),
});

/** Only web links: a javascript: or data: address on the blog page would run in readers' browsers. */
const webUrl = z
  .string()
  .trim()
  .max(LIMITS.linkUrl, `주소는 ${LIMITS.linkUrl}자까지 쓸 수 있습니다.`)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "http:// 또는 https://로 시작하는 주소를 입력해 주세요.");

export const LinksBody = z.strictObject({
  items: z
    .array(z.strictObject({ url: webUrl, name: z.string().trim().min(1, "이름을 입력해 주세요.").max(LIMITS.linkName, `링크 이름은 ${LIMITS.linkName}자까지 쓸 수 있습니다.`) }))
    .max(LIMITS.links, `링크는 ${LIMITS.links}개까지 넣을 수 있습니다.`),
});

/** 피드에서 숨긴 글·블로그 (유저 시나리오 C8). 늘 통째로 보내고, 최근 것부터 각 500개까지. */
const HIDE_ID = z.string().regex(/^[0-9a-f-]{36}$/, { error: "숨길 글·블로그 id가 올바르지 않아요." });
export const FEED_HIDDEN_MAX = 500;
export const FeedHiddenBody = z.strictObject({
  posts: z.array(HIDE_ID).max(FEED_HIDDEN_MAX, { error: `숨긴 글은 ${FEED_HIDDEN_MAX}개까지예요.` }),
  blogs: z.array(HIDE_ID).max(FEED_HIDDEN_MAX, { error: `숨긴 블로그는 ${FEED_HIDDEN_MAX}개까지예요.` }),
});

export const PluginBody = z.strictObject({ on: z.boolean({ error: "켜기(true)·끄기(false)로 보내 주세요." }) });

export const isPluginId = (id: string): id is (typeof PLUGIN_IDS)[number] => (PLUGIN_IDS as readonly string[]).includes(id);

/** A saved document: my sections (possibly partial) plus sections other areas add (category, comments, address …). */
export type SavedSettings = Partial<BlogSettings> & Record<string, unknown>;

/**
 * Saved document → full settings: anything missing (older saves, new sections) takes the starting value.
 * Sections this file does not know are kept as they are, so saving here never wipes another area's settings.
 */
export function withDefaults(saved: SavedSettings | null): BlogSettings & Record<string, unknown> {
  const s: SavedSettings = saved ?? {};
  return {
    ...s,
    sidebarModules: s.sidebarModules ?? DEFAULT_SETTINGS.sidebarModules,
    sidebar: { ...DEFAULT_SETTINGS.sidebar, ...s.sidebar },
    menu: s.menu ?? DEFAULT_SETTINGS.menu,
    links: s.links ?? DEFAULT_SETTINGS.links,
    plugins: { ...DEFAULT_SETTINGS.plugins, ...s.plugins },
    mobile: { ...DEFAULT_SETTINGS.mobile, ...s.mobile },
    contents: { ...DEFAULT_SETTINGS.contents, ...s.contents },
    font: { ...DEFAULT_SETTINGS.font, ...s.font },
    share: { ...DEFAULT_SETTINGS.share, ...s.share },
    timezone: s.timezone ?? DEFAULT_SETTINGS.timezone,
    // [자리] comment
    comments: { ...DEFAULT_SETTINGS.comments, ...s.comments },
    // [자리] category
    category: { ...DEFAULT_SETTINGS.category, ...(s.category as Partial<BlogSettings["category"]> | undefined) },
    featured: Array.isArray(s.featured) ? s.featured.filter((x): x is string => typeof x === "string").slice(0, FEATURED_MAX) : DEFAULT_SETTINGS.featured,
  };
}

/** PATCH: each sent section is merged into the saved one; sections not sent stay as they are. */
export function applyPatch<T extends BlogSettings>(current: T, patch: z.infer<typeof SettingsPatch>): T {
  // CCL is one setting shown on two screens (관리 > 콘텐츠 설정 "저작물 사용 허가", 설정 > 콘텐츠 공유 설정 "CCL 설정"):
  // saving either one saves both (유저 시나리오 B 서체·공유 문제 2).
  const cclShown = patch.share?.ccl !== undefined ? patch.share.ccl === "사용" : patch.contents?.ccl !== undefined ? patch.contents.ccl === "표시합니다" : null;
  const ccl = cclShown === null ? {} : { contents: { ccl: cclShown ? "표시합니다" : "표시하지 않습니다" }, share: { ccl: cclShown ? "사용" : "사용 안 함" } } as const;
  return {
    ...current,
    sidebar: { ...current.sidebar, ...patch.sidebar },
    mobile: { ...current.mobile, ...patch.mobile },
    contents: { ...current.contents, ...patch.contents, ...ccl.contents },
    font: { ...current.font, ...patch.font },
    share: { ...current.share, ...patch.share, ...ccl.share },
    timezone: patch.timezone ?? current.timezone,
    // [자리] comment
    comments: { ...current.comments, ...patch.comments },
    // [자리] category
    category: { ...current.category, ...patch.category },
    featured: patch.featured ?? current.featured,
  };
}
