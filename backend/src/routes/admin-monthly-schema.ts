// 이달의 블로그 운영자 선정 (api/admin-monthly.ts) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { AdminMonthlyPick, AdminMonthlyPicks } from "@api/admin-monthly";
import { ApiError } from "../http/errors";
import { MONTHLY_MAX } from "./home-schema";

export const unknownPickedUser = () => new ApiError(404, "NOT_FOUND", "없는 계정이 있어요.");

/** PUT /api/admin/monthly-blogs body: the month and the picked accounts in order (at most MONTHLY_MAX, no repeats). */
export const PutMonthlyPicksBody = z.strictObject({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "month는 YYYY-MM 모양으로 보내 주세요."),
  userIds: z
    .array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "회원 id가 올바르지 않습니다."))
    .max(MONTHLY_MAX, `이달의 블로그는 ${MONTHLY_MAX}개까지 고를 수 있어요.`)
    .refine((ids) => new Set(ids).size === ids.length, "같은 계정을 두 번 고를 수 없어요."),
});

export const PICK_COLUMNS = `k.user_id, u.nickname, u.login_id, b.title,
  (SELECT count(*) FROM posts p WHERE p.author_id = k.user_id AND p.status = 'PUBLISHED' AND +p.visibility = 'public'
     AND p.deleted_at IS NULL AND p.kind = 'post') AS post_count`;
export const PICK_FROM = "FROM monthly_blog_picks k JOIN users u ON u.id = k.user_id LEFT JOIN blog_profiles b ON b.user_id = k.user_id";

export interface PickRow {
  user_id: string;
  nickname: string | null;
  login_id: string | null;
  title: string | null;
  post_count: number;
}

export function toMonthlyPicks(month: string, rows: PickRow[]): AdminMonthlyPicks {
  const picks: AdminMonthlyPick[] = rows.map((r) => ({
    userId: r.user_id,
    nickname: r.nickname,
    loginId: r.login_id,
    blogTitle: r.title,
    postCount: r.post_count,
  }));
  return { month, picks, max: MONTHLY_MAX };
}
