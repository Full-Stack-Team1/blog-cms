// 이달의 블로그 운영자 선정 (#430, button_action.md 10-2). Types only. Admins only (role=admin).
// GET /api/admin/monthly-blogs?month=YYYY-MM   → AdminMonthlyPicks (그 달 고른 블로그, 고른 순서. month 없으면 이번 달 한국 시각)
// PUT /api/admin/monthly-blogs { month, userIds } → AdminMonthlyPicks (통째로 바꿈, 최대 8, 빈 배열은 선정 해제 → 자동)
// 고른 달은 GET /api/home/monthly-blogs가 이 순서로 보이고, 고르지 않은 달은 그 달 공개 글이 많은 순(자동)이다.

export interface AdminMonthlyPick {
  userId: string;
  nickname: string | null;
  loginId: string | null;
  /** 저장된 블로그 이름, 없으면 null. */
  blogTitle: string | null;
  /** 그 블로그의 공개 글 수. */
  postCount: number;
}

export interface AdminMonthlyPicks {
  /** 'YYYY-MM' (한국 시각). */
  month: string;
  picks: AdminMonthlyPick[];
  /** 고를 수 있는 최대 수(8). */
  max: number;
}

export interface PutMonthlyPicksBody {
  month: string;
  userIds: string[];
}
