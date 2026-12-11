// 블로그 프로필 입력 검사와 응답 모양 (명세 (2)-필수1 "프로필 수정", #108). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { BlogProfile, MyBlogProfile } from "@api/blog-profile";
import { ApiError } from "../http/errors";
import { Nickname, characters } from "./auth-schema";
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
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "바꿀 칸(title·nickname·intro·image·cover·icon·favicon)을 하나 이상 보내 주세요.",
  });
export type BlogProfilePatchInput = z.infer<typeof BlogProfilePatch>;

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
}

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
});

export const toMyBlogProfile = (row: ProfileRow): MyBlogProfile => ({ ...toBlogProfile(row), titleSaved: row.title !== null });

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
});

/** The photo ids a PATCH sets (not null), each once: all of them must be IMAGEs I uploaded. */
export const sentPhotoIds = (patch: BlogProfilePatchInput): string[] => [
  ...new Set(PROFILE_PHOTOS.map((box) => patch[box]).filter((id): id is string => typeof id === "string")),
];
