// GET /api/avatars (api/avatars.ts)의 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import type { Avatars } from "@api/avatars";
import { ApiError } from "../http/errors";

/** 한 번에 물을 수 있는 회원 수(목록 한 쪽이나 홈 하나). */
export const AVATAR_IDS_MAX = 50;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** ?ids=a,b,c → 회원 id들, 겹치지 않게, 보낸 순서대로. */
export function parseAvatarIds(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") throw invalid("프로필 사진을 볼 회원 id(ids)를 쉼표로 이어 보내 주세요.");
  const ids = [...new Set(value.split(",").map((id) => id.trim()).filter((id) => id !== ""))];
  if (ids.length === 0 || !ids.every((id) => ID.test(id))) throw invalid("회원 id(ids)가 올바르지 않습니다.");
  if (ids.length > AVATAR_IDS_MAX) throw invalid(`프로필 사진은 한 번에 ${AVATAR_IDS_MAX}명까지 볼 수 있어요.`);
  return ids;
}

export interface AvatarRow {
  user_id: string;
  image: string | null;
}

/** 순서 없는 행 → 물어본 순서의 답. 사진이 없는 회원은 뺀다(화면은 기본 그림을 그린다). */
export function toAvatars(ids: string[], rows: AvatarRow[]): Avatars {
  const byId = new Map(rows.map((row) => [row.user_id, row.image]));
  return { items: ids.flatMap((userId) => { const image = byId.get(userId); return image ? [{ userId, image }] : []; }) };
}
