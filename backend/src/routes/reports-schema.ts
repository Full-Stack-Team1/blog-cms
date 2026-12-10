// Inputs and row shapes of the 공용 신고 API (button_action.md 8-2). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { AdminReport, ReportReason, ReportStatus, ReportTargetType } from "@api/reports";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";

export const REPORT_PAGE_SIZE = 20;
export const DETAIL_MAX = 500;
export const RESOLVE_REASON_MIN = 2;
export const RESOLVE_REASON_MAX = 500;

/** "기타" needs a detail of at least this many characters (reports CHECK). */
export const OTHER_DETAIL_MIN = 2;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Characters as SQLite length() counts them (code points), like auth-schema.ts: "😀" is 1, but its JS .length is 2.
 * zod .min()/.max() already count this way; a hand-written check must use this, or the DB CHECK refuses what passed (500).
 */
const characters = (value: string) => [...value].length;

/**
 * SQLite length() stops at the first NUL (U+0000), so "a\u0000b" is 1 there and a CHECK on length refuses what zod let
 * through (500). Nothing a person types contains it, so it is refused as input (400).
 */
const NO_NUL = (value: string) => !value.includes("\u0000");
const NUL_MESSAGE = "쓸 수 없는 문자가 들어 있어요.";

export const TARGET_TYPES = ["post", "comment", "dm_room", "dm_message"] as const satisfies readonly ReportTargetType[];
/** Targets the server takes today (comment: #168). dm_*: the 1:1 대화 work adds them. */
export const OPEN_TARGET_TYPES = ["post", "comment"] as const satisfies readonly ReportTargetType[];
export const REASONS = ["spam", "abuse", "sexual", "privacy", "copyright", "illegal", "other"] as const satisfies readonly ReportReason[];
export const STATUSES = ["pending", "dismissed", "resolved"] as const satisfies readonly ReportStatus[];

export const REASON_LABELS: Record<ReportReason, string> = {
  spam: "스팸·광고",
  abuse: "욕설·괴롭힘",
  sexual: "음란·선정적 내용",
  privacy: "개인정보 노출",
  copyright: "저작권 침해",
  illegal: "불법 정보",
  other: "기타",
};

export const reportNotFound = () => new ApiError(404, "NOT_FOUND", "신고를 찾을 수 없어요.");
/** "글" or "댓글", for the messages below. */
const targetWord = (type: ReportTargetType) => (type === "comment" ? "댓글" : "글");
export const reportTargetNotFound = (type: ReportTargetType) => new ApiError(404, "NOT_FOUND", `신고할 ${targetWord(type)}을 찾을 수 없어요.`);
export const ownTarget = (type: ReportTargetType) => new ApiError(400, "VALIDATION_FAILED", `내가 쓴 ${targetWord(type)}은 신고할 수 없어요.`);
export const alreadyResolved = () => new ApiError(409, "CONFLICT", "이미 처리한 신고예요.");

/** 400 for a target type the server does not take yet (the table and the types already do). */
export function notOpenYet(type: ReportTargetType): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "대화 신고는 1:1 대화 기능이 서버에 합쳐진 뒤 받을 수 있어요.");
}

export const isOpenTarget = (type: ReportTargetType): type is (typeof OPEN_TARGET_TYPES)[number] =>
  (OPEN_TARGET_TYPES as readonly ReportTargetType[]).includes(type);

export const CreateReportBody = z
  .strictObject({
    targetType: z.enum(TARGET_TYPES, { message: "신고할 대상 종류가 올바르지 않습니다." }),
    targetId: z.string({ error: "신고할 대상 id가 올바르지 않습니다." }).regex(ID_PATTERN, "신고할 대상 id가 올바르지 않습니다."),
    reason: z.enum(REASONS, { message: "신고 사유를 골라 주세요." }),
    detail: z
      .string({ error: "설명을 글자로 보내 주세요." })
      .trim()
      .max(DETAIL_MAX, `설명은 ${DETAIL_MAX}자까지 쓸 수 있습니다.`)
      .refine(NO_NUL, NUL_MESSAGE)
      .nullish(),
  })
  .transform((body) => ({ ...body, detail: body.detail ? body.detail : null }))
  .refine((body) => body.reason !== "other" || (body.detail !== null && characters(body.detail) >= OTHER_DETAIL_MIN), {
    message: "기타를 골랐다면 어떤 문제인지 2자 이상 써 주세요.",
    path: ["detail"],
  });
export type CreateReportInput = z.infer<typeof CreateReportBody>;

export const ReportListQuery = z.strictObject({
  targetType: z.enum(TARGET_TYPES, { message: "대상 종류가 올바르지 않습니다." }).optional(),
  status: z.enum(STATUSES, { message: "상태가 올바르지 않습니다." }).optional(),
  user: z.string().regex(ID_PATTERN, "회원 id가 올바르지 않습니다.").optional(),
  cursor: z.string().optional(),
});

export const ResolveBody = z.strictObject({
  action: z.enum(["dismiss", "act"], { message: "기각(dismiss) 또는 조치(act)를 골라 주세요." }),
  reason: z
    .string({ error: "사유를 글자로 보내 주세요." })
    .trim()
    .min(RESOLVE_REASON_MIN, `사유를 ${RESOLVE_REASON_MIN}자 이상 써 주세요.`)
    .max(RESOLVE_REASON_MAX, `사유는 ${RESOLVE_REASON_MAX}자까지 쓸 수 있습니다.`)
    .refine(NO_NUL, NUL_MESSAGE),
});

/** A report id from the path. Anything that cannot be an id is the same 404 as a missing report. */
export function parseReportId(value: string): string {
  if (!ID_PATTERN.test(value)) throw reportNotFound();
  return value;
}

export interface ReportRow {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  detail: string | null;
  status: ReportStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  resolve_reason: string | null;
  created_at: string;
}

export const REPORT_COLUMNS =
  "r.id, r.reporter_id, r.target_type, r.target_id, r.reason, r.detail, r.status, r.resolved_by, r.resolved_at, r.resolve_reason, r.created_at";

export const toReport = (row: ReportRow): AdminReport => ({
  id: row.id,
  targetType: row.target_type,
  targetId: row.target_id,
  reason: row.reason,
  detail: row.detail,
  reporterId: row.reporter_id,
  status: row.status,
  createdAt: row.created_at,
  resolvedAt: row.resolved_at,
  resolvedBy: row.resolved_by,
  resolveReason: row.resolve_reason,
});

/** One page, newest first. `rows` is fetched one past the page; that extra row only tells whether there is a next page. */
export function toReportPage(rows: ReportRow[]): { items: AdminReport[]; nextCursor: string | null } {
  const page = rows.slice(0, REPORT_PAGE_SIZE);
  const last = page.at(-1);
  return {
    items: page.map(toReport),
    nextCursor: rows.length > REPORT_PAGE_SIZE && last ? encodeCursor({ at: last.created_at, id: last.id }) : null,
  };
}
