// 신고 (report) rules shared by the report window and its tests. The server checks the same rules (button_action.md 8-16).

/** What can be reported: a post, or one comment (with the post it is on). */
export type ReportTarget = { kind: "post"; id: string } | { kind: "comment"; id: string; postId: string };

/** Reasons offered in the report window (the categories Naver blog and Tistory both have). */
export const REPORT_REASONS = [
  { value: "spam", label: "스팸·광고" },
  { value: "sexual", label: "음란·선정적인 내용" },
  { value: "abuse", label: "욕설·비방·혐오 표현" },
  { value: "privacy", label: "개인정보 노출" },
  { value: "copyright", label: "저작권 침해" },
  { value: "illegal", label: "불법 정보" },
  { value: "etc", label: "기타" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

/** Longest extra explanation the window takes (the server checks the same number). */
export const REPORT_DETAIL_MAX = 300;

export type BlogReport = { target: ReportTarget; reason: ReportReason; detail: string; at: string };

/** One key per reported thing: "post:<id>" or "comment:<id>". One person reports a thing only once. */
export const reportKey = (t: ReportTarget) => `${t.kind}:${t.id}`;

/** Why the [신고하기] button is off, or null when the report can be sent. 기타 needs a written reason. */
export function reportProblem(reason: ReportReason | null, detail: string): string | null {
  if (!reason) return "신고 사유를 골라 주세요.";
  if (reason === "etc" && !detail.trim()) return "기타 사유를 적어 주세요.";
  if (detail.length > REPORT_DETAIL_MAX) return `${REPORT_DETAIL_MAX}자까지 쓸 수 있어요.`;
  return null;
}
