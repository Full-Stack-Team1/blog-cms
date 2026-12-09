// 글 공감 ♡ inputs and answers (button_action.md 8-4). No Workers imports, so it is unit-tested.
import type { PostCount, PostCounts } from "@api/likes";
import { ApiError } from "../http/errors";

/** Posts one GET /api/post-counts may ask about (a list page or the feed). */
export const LIKE_IDS_MAX = 50;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);
/** 공감 허용(발행 창 options.like)을 끈 글에 공감을 누르면. Taking a like back still works. */
export const likesClosed = () => new ApiError(403, "FORBIDDEN", "공감을 허용하지 않은 글이에요.");

/** ?ids=a,b,c → the ids, each once, in the order given. */
export function parseLikeIds(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") throw invalid("공감·댓글 수를 볼 글 id(ids)를 쉼표로 이어 보내 주세요.");
  const ids = [...new Set(value.split(",").map((id) => id.trim()).filter((id) => id !== ""))];
  if (ids.length === 0 || !ids.every((id) => ID.test(id))) throw invalid("글 id(ids)가 올바르지 않습니다.");
  if (ids.length > LIKE_IDS_MAX) throw invalid(`공감·댓글 수는 한 번에 ${LIKE_IDS_MAX}개 글까지 볼 수 있어요.`);
  return ids;
}

export interface LikeCountRow {
  id: string;
  like_count: number;
  liked: number;
  comment_count: number;
  /** Only GET /api/post-counts reads it. */
  bookmarked?: number;
}

/** Rows (any order) → the answer in the order asked; ids without a row are left out. */
export function toPostCounts(ids: string[], rows: LikeCountRow[]): PostCounts {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const items: PostCount[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (row) items.push({ postId: id, likeCount: row.like_count, liked: row.liked === 1, commentCount: row.comment_count, bookmarked: row.bookmarked === 1 });
  }
  return { items };
}
