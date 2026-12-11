// 블로그 초기화 inputs and the order of deletes (button_action.md 8-15). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { BlogResetBody as Body } from "@api/blog-reset";

/** The words the user types to confirm (BlogResetBody in /api/blog-reset.ts). */
export const BLOG_RESET_CONFIRM: Body["confirm"] = "블로그 초기화";

export const BlogResetBody = z.strictObject({
  confirm: z.literal(BLOG_RESET_CONFIRM, { error: `확인하려면 "${BLOG_RESET_CONFIRM}"을 그대로 입력해 주세요.` }),
});

/** R2 deletes at most this many keys in one call. */
export const R2_DELETE_MAX = 1000;

/** Tables made by PRs that may not be on this server yet: their rows go only where the table exists. */
export const OPTIONAL_TABLES = ["post_likes", "bookmarks", "post_reads", "comment_likes"] as const;
export type OptionalTable = (typeof OPTIONAL_TABLES)[number];

const MY_POSTS = "(SELECT id FROM posts WHERE author_id = ?1)";
const MY_COMMENTS = `(SELECT id FROM comments WHERE post_id IN ${MY_POSTS})`;

/**
 * The deletes, in order: rows that point at my posts, comments or media go before what they point at. Every statement binds
 * the same one value (?1, the user id), so they can run in one batch: all of them or none.
 */
export function resetStatements(present: ReadonlySet<string>): string[] {
  const optional: Record<OptionalTable, string> = {
    comment_likes: `DELETE FROM comment_likes WHERE comment_id IN ${MY_COMMENTS}`,
    post_likes: `DELETE FROM post_likes WHERE post_id IN ${MY_POSTS}`,
    bookmarks: `DELETE FROM bookmarks WHERE post_id IN ${MY_POSTS}`,
    post_reads: "DELETE FROM post_reads WHERE blog_id = ?1",
  };
  return [
    ...OPTIONAL_TABLES.filter((t) => present.has(t)).map((t) => optional[t]),
    `DELETE FROM notifications WHERE post_id IN ${MY_POSTS}`,
    `DELETE FROM comments WHERE post_id IN ${MY_POSTS}`,
    `DELETE FROM post_media WHERE post_id IN ${MY_POSTS} OR media_id IN (SELECT id FROM media WHERE owner_id = ?1)`,
    `DELETE FROM post_tags WHERE post_id IN ${MY_POSTS}`,
    // 블로그 프로필 사진 네 칸(#376, 0017): 가리키는 내 사진이 아래에서 지워지므로 비운다(이름·소개는 남김).
    "UPDATE blog_profiles SET avatar_media_id = NULL, cover_media_id = NULL, icon_media_id = NULL, favicon_media_id = NULL WHERE user_id = ?1",
    // 수정 이력(#332, 0009): 지운 글의 옛 제목·본문이 남지 않게 posts보다 먼저.
    `DELETE FROM post_revisions WHERE post_id IN ${MY_POSTS}`,
    "DELETE FROM posts WHERE author_id = ?1",
    "DELETE FROM media WHERE owner_id = ?1",
    "DELETE FROM categories WHERE user_id = ?1",
    "DELETE FROM category_trees WHERE user_id = ?1",
    "DELETE FROM blog_settings WHERE user_id = ?1",
    // 발행 기본값(0009): blog_settings처럼 처음 상태로(팀장님 #335 결정).
    "DELETE FROM user_publish_defaults WHERE user_id = ?1",
    // 스팸 필터(#329 ②, 0016): 블로그 설정처럼 처음 상태로(팀장님 2026-12-11 결정).
    "DELETE FROM comment_spam_filters WHERE user_id = ?1",
  ];
}

/** Keys in groups R2 can delete at once. */
export function chunks<T>(items: T[], size = R2_DELETE_MAX): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
