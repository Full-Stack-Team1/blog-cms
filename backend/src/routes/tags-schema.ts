// Tag input and list options (button_action.md 1-3 "태그"). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { TagSort } from "@api/posts";
import { ApiError } from "../http/errors";

/** Tags one post may have (the measured tag box allows 30). */
export const TAGS_PER_POST_MAX = 30;
/** Characters of one tag (post_tags.tag CHECK). */
export const TAG_LENGTH_MAX = 30;
/** Rows of a tag list; the sidebar tag module shows at most 100. */
export const TAG_LIST_MAX = 100;

/** The editor splits the typed text on these, so a tag that still holds one did not come from the editor. */
const SEPARATOR = /[\s,#]/;

/** One tag as sent: a leading # and surrounding spaces are dropped, then it must be 1–30 characters with no separator. */
export const Tag = z
  .string({ error: "태그를 글자로 보내 주세요." })
  .transform((value) => value.trim().replace(/^#+/, ""))
  .pipe(
    z
      .string()
      .min(1, "빈 태그는 넣을 수 없어요.")
      .max(TAG_LENGTH_MAX, `태그는 ${TAG_LENGTH_MAX}자까지 쓸 수 있어요.`)
      .refine((tag) => !SEPARATOR.test(tag), "태그에는 띄어쓰기·쉼표·#를 쓸 수 없어요."),
  );

/** `tags` of the publish and edit bodies. The same tag sent twice is kept once, in the order first sent. */
export const Tags = z
  .array(Tag, { error: "태그는 목록으로 보내 주세요." })
  .max(TAGS_PER_POST_MAX, `태그는 ${TAGS_PER_POST_MAX}개까지 넣을 수 있어요.`)
  .transform((tags) => [...new Set(tags)]);

/** ?sort= of the tag lists: popular (default, most posts first) or name. "임의순" is shuffled by the screen. */
export function parseTagSort(value: unknown): TagSort {
  if (value === undefined || value === "popular") return "popular";
  if (value === "name") return "name";
  throw new ApiError(400, "VALIDATION_FAILED", "정렬(sort)은 popular 또는 name으로 보내 주세요.");
}

/** A user id in the address. There is no users table yet, so only its shape is checked. */
export function parseBlogUserId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new ApiError(400, "VALIDATION_FAILED", "사용자 id가 올바르지 않습니다.");
  return value;
}
