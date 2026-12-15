// 블로그 프로필 입력 검사와 응답 모양 (명세 (2)-필수1 "프로필 수정", #108). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { BlogProfile, CategoryDisplay, ContentShare, BlogSection, BlogSectionKey, BlogView, MyBlogProfile, SidebarLayout } from "@api/blog-profile";
import { ApiError } from "../http/errors";
import { Nickname, characters } from "./auth-schema";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { MEDIA_ID } from "./media-image";

/** 블로그명 1–25자, 소개글 0–200자 (front/src/dummy/blog-settings.ts BLOG_INFO_MAX). blog_profiles checks the same numbers. */
export const TITLE_MAX = 25;
export const INTRO_MAX = 200;
/** A user with no blog_profiles row: no saved name, empty intro, revision 1 (like blog_settings). */
export const FIRST_REVISION = 1;

export const blogNotFound = () => new ApiError(404, "NOT_FOUND", "블로그를 찾을 수 없습니다.");

const Title = z
  .string({ error: "블로그 이름을 글자로 보내 주세요." })
  .trim()
  .refine((value) => characters(value) >= 1, "블로그 이름을 입력해 주세요.")
  .refine((value) => characters(value) <= TITLE_MAX, `블로그 이름은 ${TITLE_MAX}자까지 쓸 수 있어요.`);

const Intro = z
  .string({ error: "소개글을 글자로 보내 주세요." })
  .trim()
  .refine((value) => characters(value) <= INTRO_MAX, `소개글은 ${INTRO_MAX}자까지 쓸 수 있어요.`);

/** The photo boxes (#376) and their blog_profiles columns (0017, names agreed in #201). */
export const PROFILE_PHOTOS = ["image", "cover", "icon", "favicon"] as const;
export type ProfilePhoto = (typeof PROFILE_PHOTOS)[number];
export const PHOTO_COLUMN: Record<ProfilePhoto, string> = {
  image: "avatar_media_id",
  cover: "cover_media_id",
  icon: "icon_media_id",
  favicon: "favicon_media_id",
};

/** A photo box: a media id, or null to take the photo off. Whether it is my IMAGE is checked in the write (blog-profile.ts). */
const PhotoId = z
  .string({ error: "사진 id 형식이 맞지 않아요." })
  .regex(MEDIA_ID, "사진 id 형식이 맞지 않아요.")
  .nullable();

/** 전화번호 (#390): digits, "-", spaces and a leading "+"; 8–15 digits (E.164 is at most 15), 20 characters (blog_profiles). */
export const PHONE_MAX = 20;
export const PHONE_DIGITS_MIN = 8;
export const PHONE_DIGITS_MAX = 15;
const PHONE_SHAPE = /^\+?[0-9 -]+$/;
const phoneDigits = (value: string) => value.replace(/[^0-9]/g, "").length;
const Phone = z
  .string({ error: "전화번호 형식이 맞지 않아요." })
  .trim()
  .refine(
    (value) =>
      value.length <= PHONE_MAX &&
      PHONE_SHAPE.test(value) &&
      phoneDigits(value) >= PHONE_DIGITS_MIN &&
      phoneDigits(value) <= PHONE_DIGITS_MAX,
    "전화번호 형식이 맞지 않아요.",
  )
  .nullable();

/** 홈편집 보이기/숨기기 영역 (#390), in the order the answer lists them. */
export const SECTION_KEYS = ["intro", "popular"] as const satisfies readonly BlogSectionKey[];
const Sections = z
  .array(
    z.strictObject({
      key: z.enum(SECTION_KEYS, { error: "영역은 intro·popular 중 하나로 보내 주세요." }),
      visible: z.boolean({ error: "보이기(true)·숨기기(false)로 보내 주세요." }),
    }),
    { error: "영역을 [{ key, visible }] 목록으로 보내 주세요." },
  )
  .min(1, "바꿀 영역을 하나 이상 보내 주세요.")
  .refine((list) => new Set(list.map((s) => s.key)).size === list.length, "같은 영역을 두 번 보낼 수 없어요.");

/** 기본 보기 (#390, 8-5 보기 3개). "card" is what the screen opens with until it is saved. */
export const VIEWS = ["grid", "list", "card"] as const satisfies readonly BlogView[];
export const DEFAULT_VIEW: BlogView = "card";
const DefaultView = z.enum(VIEWS, { error: "기본 보기는 grid·list·card 중 하나로 보내 주세요." });

/** The boxes that change something; phoneConsent alone changes nothing, so it does not count as "a box sent". */
const CHANGING = [
  "title", "nickname", "intro", "image", "cover", "icon", "favicon", "phone", "phonePublic", "sections", "defaultView",
] as const;

/** PATCH /api/blog: only the boxes sent change. Unknown boxes and an empty body are refused, so a typo is not a silent 200. */
export const BlogProfilePatch = z
  .strictObject({
    title: Title.optional(),
    nickname: Nickname.optional(),
    intro: Intro.optional(),
    image: PhotoId.optional(),
    cover: PhotoId.optional(),
    icon: PhotoId.optional(),
    favicon: PhotoId.optional(),
    phone: Phone.optional(),
    phoneConsent: z.boolean({ error: "동의(true)·동의 안 함(false)으로 보내 주세요." }).optional(),
    phonePublic: z.boolean({ error: "공개(true)·비공개(false)로 보내 주세요." }).optional(),
    sections: Sections.optional(),
    defaultView: DefaultView.optional(),
  })
  .refine((body) => CHANGING.some((box) => body[box] !== undefined), {
    message: `바꿀 칸(${CHANGING.join("·")})을 하나 이상 보내 주세요.`,
  });
export type BlogProfilePatchInput = z.infer<typeof BlogProfilePatch>;

export const phoneConsentNeeded = () =>
  new ApiError(400, "VALIDATION_FAILED", "전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요.");
export const phoneMissing = () => new ApiError(400, "VALIDATION_FAILED", "저장된 전화번호가 없어요.");

/**
 * The phone rules that need the saved row (#390): saving a phone needs phoneConsent: true in the same body, and making it
 * public needs a phone after this PATCH. Throws the 400; the route calls it before writing.
 */
export function checkPhone(patch: BlogProfilePatchInput, next: ProfileRow): void {
  if (typeof patch.phone === "string" && patch.phoneConsent !== true) throw phoneConsentNeeded();
  if (patch.phonePublic === true && next.phone === null) throw phoneMissing();
}

/** users LEFT JOIN blog_profiles: title and intro are NULL when the user never saved a profile. */
export interface ProfileRow {
  id: string;
  nickname: string | null;
  title: string | null;
  intro: string | null;
  revision: number | null;
  image: string | null;
  cover: string | null;
  icon: string | null;
  favicon: string | null;
  /** #390 (0018). phonePublic is 0·1, sections the stored JSON, defaultView NULL only when the user has no row. */
  phone: string | null;
  phonePublic: number | null;
  sections: string | null;
  defaultView: string | null;
  /** #400: how many people added this user as a neighbor, and the owner's blog_settings JSON (NULL = never saved). */
  neighborCount: number;
  settings: string | null;
}

/** The SELECT list for ProfileRow's #390 boxes from blog_profiles p. */
export const HOME_SELECT = "p.phone, p.phone_public AS phonePublic, p.sections, p.default_view AS defaultView";

/**
 * #400, for users u: 이웃 수 = rows that added u (the "나를 추가한" list and the stats 구독자 count use the same rows; index
 * neighbors_target_created), and u's blog settings for the 카테고리 표시 설정.
 */
export const INFO_SELECT =
  "(SELECT count(*) FROM neighbors n WHERE n.target_id = u.id) AS neighborCount, (SELECT s.settings FROM blog_settings s WHERE s.user_id = u.id) AS settings";

/** 카테고리 표시 설정 others need to draw the category menu (#400): the owner's saved values, or the settings screen's start. */
export function readCategoryDisplay(stored: string | null): CategoryDisplay {
  let saved: SavedSettings | null = null;
  try {
    saved = stored ? (JSON.parse(stored) as SavedSettings) : null;
  } catch {
    // blog_settings checks json_valid; a broken value would read as "never saved"
  }
  const { nameLength, showCount } = withDefaults(saved).category;
  return { nameLength, showCount };
}

/** 대표글 (홈편집): the post ids the owner picked, in order. The screen shows those it can read. */
export function readFeatured(stored: string | null): string[] {
  try {
    return withDefaults(stored ? (JSON.parse(stored) as SavedSettings) : null).featured;
  } catch {
    return [];
  }
}

/** 콘텐츠 공유 설정 (8-15) as the post screen applies it; never saved (or unreadable JSON): the settings screen's start. */
export function readContentShare(stored: string | null): ContentShare {
  let saved: SavedSettings | null = null;
  try {
    saved = stored ? (JSON.parse(stored) as SavedSettings) : null;
  } catch {
    // blog_settings checks json_valid; a broken value would read as "never saved"
  }
  const all = withDefaults(saved);
  const { rightClick, source, ccl } = all.share;
  // 콘텐츠 설정(contents)의 CCL 표시·단락 앞뒤 공백도 글 화면이 쓴다 (A20, 정민성 시나리오 2026-12-11).
  // 플러그인 "마우스 오른쪽 클릭 금지"를 켜도 같은 효과 (유저 시나리오 C16, 팀장 2026-12-15 결정).
  return {
    noRightClick: rightClick === "사용" || all.plugins.rightclick?.on === true,
    source: source === "사용",
    ccl: ccl === "사용" || all.contents.ccl === "표시합니다",
    paragraphSpace: all.contents.paragraphSpace === "사용합니다",
  };
}

/** 블로그 꾸미기 (유저 시나리오 C15): 사이드바 모듈 순서·메뉴·나의 링크를 블로그 사이드바가 그린다. 저장 전이면 기본값. */
export function readSidebarLayout(stored: string | null): SidebarLayout {
  let saved: SavedSettings | null = null;
  try {
    saved = stored ? (JSON.parse(stored) as SavedSettings) : null;
  } catch {
    // a broken value reads as "never saved"
  }
  const all = withDefaults(saved);
  return { modules: all.sidebarModules, menu: all.menu, links: all.links };
}

/** Both sections in answer order from the stored JSON; a section never saved (or unreadable JSON) is visible. */
export function readSections(stored: string | null): BlogSection[] {
  const saved = new Map<string, boolean>();
  try {
    const list: unknown = stored ? JSON.parse(stored) : [];
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item && typeof item.key === "string" && typeof item.visible === "boolean") saved.set(item.key, item.visible);
      }
    }
  } catch {
    // a broken value reads as "never saved"
  }
  return SECTION_KEYS.map((key) => ({ key, visible: saved.get(key) ?? true }));
}

const readView = (stored: string | null): BlogView =>
  (VIEWS as readonly string[]).includes(stored ?? "") ? (stored as BlogView) : DEFAULT_VIEW;

/**
 * "Photo m is in one of the four boxes of some blog profile" as SQL on media m: one EXISTS per column so each uses its index
 * (0017). media.ts USED_OUTSIDE_POSTS is this (here so it is unit-tested without Workers imports).
 */
export const USED_BY_PROFILE = `(${PROFILE_PHOTOS.map(
  (box) => `EXISTS (SELECT 1 FROM blog_profiles bp WHERE bp.${PHOTO_COLUMN[box]} = m.id)`,
).join(" OR ")})`;

/** The SELECT list for ProfileRow's photo boxes from blog_profiles p (NULL when the user has no row). */
export const PHOTO_SELECT = PROFILE_PHOTOS.map((box) => `p.${PHOTO_COLUMN[box]} AS ${box}`).join(", ");

/** The cover text of a blog never named (8-5): "<닉네임>님의 블로그", or null when there is no nickname either. */
export const defaultTitle = (nickname: string | null): string | null => (nickname ? `${nickname}님의 블로그` : null);

export const toBlogProfile = (row: ProfileRow): BlogProfile => ({
  userId: row.id,
  title: row.title ?? defaultTitle(row.nickname),
  nickname: row.nickname,
  intro: row.intro ?? "",
  image: row.image ?? null,
  cover: row.cover ?? null,
  icon: row.icon ?? null,
  favicon: row.favicon ?? null,
  phone: publicPhone(row),
  sections: readSections(row.sections),
  defaultView: readView(row.defaultView),
  neighborCount: row.neighborCount ?? 0,
  categoryDisplay: readCategoryDisplay(row.settings),
  contentShare: readContentShare(row.settings),
  featuredPostIds: readFeatured(row.settings),
  sidebarLayout: readSidebarLayout(row.settings),
});

/** What others see of the phone (#390): only when the owner made it public and shows the intro section it sits in. */
function publicPhone(row: ProfileRow): string | null {
  if (row.phone === null || row.phonePublic !== 1) return null;
  return readSections(row.sections).find((s) => s.key === "intro")?.visible ? row.phone : null;
}

export const toMyBlogProfile = (row: ProfileRow): MyBlogProfile => ({
  ...toBlogProfile(row),
  phone: row.phone ?? null,
  titleSaved: row.title !== null,
  phonePublic: row.phone !== null && row.phonePublic === 1,
});

/** The stored sections after a PATCH: the sections sent change, the others keep their value. */
function patchSections(stored: string | null, sent: BlogSection[]): string {
  const next = new Map(sent.map((s) => [s.key, s.visible]));
  return JSON.stringify(readSections(stored).map((s) => ({ key: s.key, visible: next.get(s.key) ?? s.visible })));
}

/** The row after a PATCH: boxes not sent keep their value. */
export const applyPatch = (row: ProfileRow, patch: BlogProfilePatchInput): ProfileRow => ({
  ...row,
  title: patch.title ?? row.title,
  nickname: patch.nickname ?? row.nickname,
  intro: patch.intro ?? row.intro,
  image: patch.image !== undefined ? patch.image : row.image,
  cover: patch.cover !== undefined ? patch.cover : row.cover,
  icon: patch.icon !== undefined ? patch.icon : row.icon,
  favicon: patch.favicon !== undefined ? patch.favicon : row.favicon,
  // #390: deleting the phone (null) also turns its public flag off.
  phone: patch.phone !== undefined ? patch.phone : row.phone,
  phonePublic: patch.phone === null ? 0 : patch.phonePublic !== undefined ? Number(patch.phonePublic) : row.phonePublic ?? 0,
  sections: patch.sections ? patchSections(row.sections, patch.sections) : row.sections,
  defaultView: patch.defaultView ?? row.defaultView ?? DEFAULT_VIEW,
});

/** The photo ids a PATCH sets (not null), each once: all of them must be IMAGEs I uploaded. */
export const sentPhotoIds = (patch: BlogProfilePatchInput): string[] => [
  ...new Set(PROFILE_PHOTOS.map((box) => patch[box]).filter((id): id is string => typeof id === "string")),
];
