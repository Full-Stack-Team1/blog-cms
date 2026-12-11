// 운영자 글 관리 (운영자 화면 /moderator/posts, 콘솔 위 숫자 3칸). Types only. Admins only (role=admin).
// GET  /api/admin/posts?tab=&q=&page=   → AdminPostPage (발행한 글, 새 글부터 20개씩)
// GET  /api/admin/posts/summary         → AdminPostSummary
// POST /api/admin/posts/:id/hide        → AdminPost (비공개로 바꾸고 운영자 잠금: 신고 처리의 "조치"와 같다)
// POST /api/admin/posts/:id/unhide      → AdminPost (잠금만 푼다. 글은 비공개로 남고, 작성자가 다시 공개할 수 있다)

/** 탭: 전체 · 공개 · 이웃공개(이웃·서로이웃) · 비공개 · 운영자가 숨긴 글. */
export type AdminPostTab = "all" | "public" | "neighbor" | "private" | "locked";

export interface AdminPost {
  id: string;
  title: string;
  /** 글 주소의 슬러그(0032). 없으면 null(주소는 id). */
  slug: string | null;
  authorId: string;
  /** 닉네임, 없으면 아이디. 둘 다 없으면 null. */
  authorName: string | null;
  visibility: "public" | "neighbor" | "mutual" | "private";
  /** 운영자가 숨긴 글(0007 admin_locked). 작성자가 다시 공개할 수 없다. */
  adminLocked: boolean;
  publishedAt: string;
  /** 이 글에 처리 안 된 신고 수. */
  openReports: number;
}

export interface AdminPostPage {
  items: AdminPost[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminPostSummary {
  /** 처리 안 된 신고(글·댓글·대화 모두). */
  openReports: number;
  /** 운영자가 숨긴 글(지우지 않은 것). */
  lockedPosts: number;
  /** 오늘(한국 시각 0시부터) 발행한 글. */
  todayPosts: number;
}

/**
 * 예약 발행 (운영자 화면 /moderator/scheduled): 회원들이 예약 발행을 걸어 둔 글(임시저장, publish_at 있음, 휴지통 아님).
 * GET /api/admin/posts/scheduled?page= → AdminScheduledPage, 예약 시각이 가까운 것부터 20개씩.
 */
export interface AdminScheduledPost {
  id: string;
  title: string;
  authorId: string;
  /** 닉네임, 없으면 아이디. 둘 다 없으면 null. */
  authorName: string | null;
  /** 발행될 공개 범위(예약 때 저장한 값). */
  visibility: "public" | "neighbor" | "mutual" | "private" | "protected";
  /** 카테고리 이름, 없으면 null. */
  categoryName: string | null;
  /** 예약 시각(ISO 8601 UTC). */
  publishAt: string;
  /** 마지막으로 고친 시각. */
  updatedAt: string;
}

export interface AdminScheduledPage {
  items: AdminScheduledPost[];
  total: number;
  page: number;
  pageSize: number;
}

/** GET /api/admin/posts/scheduled/:id → 예약 글 하나와 본문(TipTap JSON). 예약이 없거나 지운 글은 404. */
export interface AdminScheduledDetail extends AdminScheduledPost {
  doc: unknown;
}

/**
 * POST /api/admin/posts/scheduled/cancel body (Idempotency-Key). 고른 글의 예약을 운영자가 취소한다(글은 임시저장으로 남음).
 * reason은 앞뒤 공백을 지우고 5~500자, ids는 1~100개. 작성자마다 같은 사유로 운영자 쪽지가 간다.
 */
export interface CancelSchedulesBody {
  ids: string[];
  reason: string;
}

/** 그 사이 발행됐거나 이미 취소된 글은 빠진다. 하나도 없으면 404 "취소할 예약 글이 없어요." */
export interface CancelSchedulesResult {
  canceled: string[];
}
