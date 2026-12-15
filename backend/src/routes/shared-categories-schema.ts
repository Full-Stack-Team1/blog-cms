// 함께 쓰는 카테고리 입력 (button_action.md 1-3·10-15). No Workers imports, so it is unit-tested.
import { z } from "zod";
import { CATEGORY_NAME_MAX } from "./categories-schema";

/** 삭제 사유 글자 수 (category_removals.reason CHECK). */
export const REMOVAL_REASON_MAX = 100;
/** Names the 발행 창 uses for its own rows; a category with one of them could not be picked. */
const RESERVED = ["카테고리 없음", "직접입력", "기존 카테고리"];

const Name = z
  .string({ error: "카테고리 이름을 글자로 보내 주세요." })
  .trim()
  .min(1, "카테고리 이름을 입력해 주세요.")
  .max(CATEGORY_NAME_MAX, `카테고리 이름은 ${CATEGORY_NAME_MAX}자까지 쓸 수 있어요.`);

/** POST /api/categories. Runs of spaces become one, so "맛  집" and "맛 집" are not two categories. */
export const CategoryAddBody = z.strictObject({
  name: Name.transform((v) => v.replace(/\s+/g, " ")).refine((v) => !RESERVED.includes(v), "쓸 수 없는 카테고리 이름이에요."),
});

/** POST /api/admin/categories/delete. The name is sent as listed (an old one may hold anything). */
export const CategoryDeleteBody = z.strictObject({
  name: z.string({ error: "카테고리 이름을 보내 주세요." }).min(1, "카테고리 이름을 보내 주세요.").max(CATEGORY_NAME_MAX),
  reason: z
    .string({ error: "삭제 사유를 입력해 주세요." })
    .trim()
    .min(1, "삭제 사유를 입력해 주세요.")
    .max(REMOVAL_REASON_MAX, `삭제 사유는 ${REMOVAL_REASON_MAX}자까지 쓸 수 있어요.`),
});
