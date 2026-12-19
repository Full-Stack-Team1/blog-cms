// 회원 탈퇴 (유저 시나리오 C19, 약관 제10조 "언제든 탈퇴"). DELETE /api/me가 쓰는 입력 검사와 지울 문장들.
// 블로그 초기화(blog-reset-schema.ts)로 내 글·사진·카테고리·설정을 먼저 지운 뒤, 여기 문장으로 나머지 영역에 남은 내 흔적과
// users 행을 지운다. 모두 한 batch로 돌아 전부 되거나 하나도 안 된다(routes/auth-me.ts).
import { z } from "zod";

/** 화면이 보내야 하는 확인 문구. 잘못 눌러 지우는 일을 막는다. */
export const WITHDRAW_CONFIRM = "탈퇴합니다";

export const WithdrawBody = z.strictObject({
  confirm: z.literal(WITHDRAW_CONFIRM, { error: `확인 칸에 "${WITHDRAW_CONFIRM}"를 그대로 적어 주세요.` }),
});

const MY_ROOMS = "(SELECT id FROM dm_rooms WHERE user_a_id = ?1 OR user_b_id = ?1)";
const MY_THREADS = "(SELECT id FROM support_threads WHERE user_id = ?1)";
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/** 블로그 초기화 다음에 돌리는 문장. 모두 ?1 = 탈퇴하는 회원 id. 표가 없을 수 있는 것은 present로 거른다. */
export function withdrawStatements(present: ReadonlySet<string>): string[] {
  const optional: Record<string, string> = {
    post_likes: "DELETE FROM post_likes WHERE user_id = ?1",
    bookmarks: "DELETE FROM bookmarks WHERE user_id = ?1",
    comment_likes: "DELETE FROM comment_likes WHERE user_id = ?1",
    post_reads: "DELETE FROM post_reads WHERE viewer_id = ?1",
  };
  return [
    ...Object.keys(optional).filter((t) => present.has(t)).map((t) => optional[t]),
    // 남의 글에 쓴 댓글·방명록: 답글 흐름이 끊기지 않게 "삭제된 댓글"로 남긴다(본문은 비움).
    `UPDATE comments SET text = '', deleted_at = ${NOW}, deleted_by = ?1 WHERE user_id = ?1 AND deleted_at IS NULL`,
    `UPDATE guestbook SET text = '', deleted_at = ${NOW}, deleted_by = ?1 WHERE user_id = ?1 AND deleted_at IS NULL`,
    // 남의 글에 단 문장 의견(#610)도 댓글처럼 자리만 남긴다.
    `UPDATE post_opinions SET text = '', deleted_at = ${NOW}, deleted_by = ?1 WHERE user_id = ?1 AND deleted_at IS NULL`,
    "DELETE FROM guestbook WHERE blog_id = ?1",
    // blog's issue에 단 댓글(0040): 답글이 없는 한 줄 목록이라 자리를 남기지 않고 지운다.
    "DELETE FROM site_issue_comments WHERE author_id = ?1",
    "DELETE FROM notifications WHERE user_id = ?1 OR actor_id = ?1",
    "DELETE FROM neighbors WHERE user_id = ?1 OR target_id = ?1",
    "DELETE FROM neighbor_groups WHERE user_id = ?1",
    `DELETE FROM dm_messages WHERE room_id IN ${MY_ROOMS}`,
    "DELETE FROM dm_rooms WHERE user_a_id = ?1 OR user_b_id = ?1",
    "DELETE FROM user_blocks WHERE blocker_id = ?1 OR blocked_id = ?1",
    "DELETE FROM blog_members WHERE user_id = ?1 OR blog_id = ?1",
    "DELETE FROM operator_note_recipients WHERE user_id = ?1",
    `DELETE FROM support_messages WHERE thread_id IN ${MY_THREADS}`,
    "DELETE FROM support_threads WHERE user_id = ?1",
    "DELETE FROM reports WHERE reporter_id = ?1",
    "DELETE FROM monthly_blog_picks WHERE user_id = ?1",
    "DELETE FROM post_schedule_cancels WHERE author_id = ?1",
    "DELETE FROM user_sanctions WHERE user_id = ?1",
    "DELETE FROM user_managers WHERE user_id = ?1",
    "DELETE FROM blog_profiles WHERE user_id = ?1",
    "DELETE FROM users WHERE id = ?1",
  ];
}

/** withdrawStatements가 쓰는 표 가운데 없을 수 있는 것(present로 확인). */
export const WITHDRAW_OPTIONAL_TABLES = ["post_likes", "bookmarks", "comment_likes", "post_reads"] as const;
