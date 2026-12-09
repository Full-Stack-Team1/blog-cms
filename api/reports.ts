// 공용 신고 (명세 (2)-필수2 "댓글 신고", button_action.md 8-2). Types only.

/** post 글 · comment 댓글 · dm_room 대화방 · dm_message 대화 메시지. dm_* are answered 400 until the 1:1 대화 feature takes them. */
export type ReportTargetType = "post" | "comment" | "dm_room" | "dm_message";

/** 스팸·광고 / 욕설·괴롭힘 / 음란·선정적 내용 / 개인정보 노출 / 저작권 침해 / 불법 정보 / 기타(설명 필수). */
export type ReportReason = "spam" | "abuse" | "sexual" | "privacy" | "copyright" | "illegal" | "other";

/** pending 처리 전 · dismissed 기각 · resolved 조치함. */
export type ReportStatus = "pending" | "dismissed" | "resolved";

/** POST /api/reports body. detail up to 500자; required (2자 이상) when reason is "other". */
export interface CreateReportBody {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  detail?: string;
}

/** POST /api/reports → data (201, or 200 with the same report when mine on that target is still pending). */
export interface CreatedReport {
  id: string;
  status: ReportStatus;
}

/* ---------- 관리자 (role=admin) ---------- */

export interface AdminReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  detail: string | null;
  reporterId: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolveReason: string | null;
}

/** GET /api/admin/reports?targetType=&status=&user=&cursor= → data, with nextCursor. user = reports about this user's things. */
export interface AdminReportPage {
  items: AdminReport[];
}

/** GET /api/admin/reports/:id → data: the report and what was reported ("missing" when it is gone). */
export interface AdminReportDetail {
  report: AdminReport;
  target:
    | { kind: "post"; postId: string; title: string; authorId: string; visibility: string; deleted: boolean }
    /** A deleted comment still has its text. postTitle is null only if the post row is gone. */
    | { kind: "comment"; commentId: string; postId: string; postTitle: string | null; authorId: string; text: string; deleted: boolean }
    | { kind: "missing" };
}

/** POST /api/admin/reports/:id/resolve body. dismiss 기각 · act 조치(글 → 비공개로 바꿈, 댓글 → 지움). reason 2–500자. */
export interface ResolveReportBody {
  action: "dismiss" | "act";
  reason: string;
}
