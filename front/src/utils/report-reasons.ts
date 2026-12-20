// 신고 사유·대상 (docs/dm-chat-design.md D12, R12): one list for 글 · 댓글 · 대화, shared by the blog's report dialog and the
// operator screens. Values match the server (api/reports.ts ReportReason / ReportTargetType).

export type ReportReason = "spam" | "abuse" | "sexual" | "privacy" | "copyright" | "illegal" | "other";
export type ReportTarget = "post" | "comment" | "opinion" | "dm_room" | "dm_message";

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "spam", label: "스팸·광고" },
  { id: "abuse", label: "욕설·괴롭힘" },
  { id: "sexual", label: "음란·선정적 내용" },
  { id: "privacy", label: "개인정보 노출" },
  { id: "copyright", label: "저작권 침해" },
  { id: "illegal", label: "불법 정보" },
  { id: "other", label: "기타" },
];

export const REPORT_REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label])) as Record<ReportReason, string>;

export const REPORT_TARGET_LABELS: Record<ReportTarget, string> = {
  post: "글",
  comment: "댓글",
  opinion: "의견",
  dm_room: "대화방",
  dm_message: "대화 메시지",
};

/** 기타 needs a reason in words, at least this long (the server's CHECK). */
export const REPORT_DETAIL_MIN = 2;
export const REPORT_DETAIL_MAX = 500;
/** Reasons an operator should look at first. */
export const URGENT_REPORT_REASONS: ReadonlySet<string> = new Set<ReportReason>(["sexual", "privacy", "illegal"]);

/** Whether the dialog may be sent: a reason, and words for 기타. */
export const reportReady = (reason: ReportReason | null, detail: string) =>
  reason !== null && (reason !== "other" || detail.trim().length >= REPORT_DETAIL_MIN);
