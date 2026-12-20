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

export const TARGET_TYPES = ["post", "comment", "opinion", "dm_room", "dm_message"] as const satisfies readonly ReportTargetType[];
/** 신고 목록 탭: 글 · 댓글(문장 의견 포함, #622) · 대화(대화방 신고와 메시지 신고를 함께). */
export const REPORT_KINDS = ["post", "comment", "dm"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
/** The target types one tab shows. */
export const KIND_TYPES: Record<ReportKind, readonly ReportTargetType[]> = {
  post: ["post"],
  comment: ["comment", "opinion"],
  dm: ["dm_room", "dm_message"],
};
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
/** What was reported, with its 을/를 and 은/는, for the messages below. */
const TARGET_WORDS: Record<ReportTargetType, { object: string; topic: string }> = {
  post: { object: "글을", topic: "글은" },
  comment: { object: "댓글을", topic: "댓글은" },
  opinion: { object: "의견을", topic: "의견은" },
  dm_room: { object: "대화방을", topic: "대화방은" },
  dm_message: { object: "메시지를", topic: "메시지는" },
};
export const reportTargetNotFound = (type: ReportTargetType) => new ApiError(404, "NOT_FOUND", `신고할 ${TARGET_WORDS[type].object} 찾을 수 없어요.`);
export const ownTarget = (type: ReportTargetType) =>
  new ApiError(400, "VALIDATION_FAILED", `내가 ${type === "dm_message" ? "보낸" : "쓴"} ${TARGET_WORDS[type].topic} 신고할 수 없어요.`);
export const alreadyResolved = () => new ApiError(409, "CONFLICT", "이미 처리한 신고예요.");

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
  kind: z.enum(REPORT_KINDS, { message: "신고 종류가 올바르지 않습니다." }).optional(),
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
  reporter_name: string | null;
  owner_id: string | null;
  owner_name: string | null;
  preview: string | null;
  room_id: string | null;
}

/**
 * Each report with who reported it and whose thing it is (owner: the post's or comment's writer, the message's sender,
 * or, for a room, the other person in it), a short look at what was reported, and the room of a 대화 report.
 * Use as `SELECT ${REPORT_COLUMNS} ${REPORT_FROM}`; the inner r has the reports columns plus owner_id, and its target_type
 * is the API's: a report on a 문장 의견 is stored as 'comment' with is_opinion = 1 (0047).
 */
const OWNER_ID = `CASE r.target_type
    WHEN 'post' THEN (SELECT author_id FROM posts WHERE id = r.target_id)
    WHEN 'comment' THEN
      CASE r.is_opinion WHEN 1 THEN (SELECT user_id FROM post_opinions WHERE id = r.target_id) ELSE (SELECT user_id FROM comments WHERE id = r.target_id) END
    WHEN 'dm_message' THEN (SELECT sender_id FROM dm_messages WHERE id = r.target_id)
    ELSE (SELECT CASE WHEN user_a_id = r.reporter_id THEN user_b_id ELSE user_a_id END FROM dm_rooms WHERE id = r.target_id)
  END`;
export const REPORT_FROM = `FROM (SELECT r.id, r.reporter_id, CASE r.is_opinion WHEN 1 THEN 'opinion' ELSE r.target_type END AS target_type, r.target_id, r.reason,
    r.detail, r.status, r.resolved_by, r.resolved_at, r.resolve_reason, r.created_at, ${OWNER_ID} AS owner_id FROM reports r) r
  LEFT JOIN users ru ON ru.id = r.reporter_id LEFT JOIN users ou ON ou.id = r.owner_id`;
export const REPORT_COLUMNS = `r.id, r.reporter_id, r.target_type, r.target_id, r.reason, r.detail, r.status, r.resolved_by, r.resolved_at,
  r.resolve_reason, r.created_at, ru.nickname AS reporter_name, r.owner_id, ou.nickname AS owner_name,
  CASE r.target_type
    WHEN 'post' THEN (SELECT title FROM posts WHERE id = r.target_id)
    WHEN 'comment' THEN (SELECT substr(text, 1, 100) FROM comments WHERE id = r.target_id)
    WHEN 'opinion' THEN (SELECT substr(text, 1, 100) FROM post_opinions WHERE id = r.target_id)
    WHEN 'dm_message' THEN (SELECT CASE WHEN kind = 'post' THEN '(글 공유)' ELSE substr(body, 1, 100) END FROM dm_messages WHERE id = r.target_id)
  END AS preview,
  CASE r.target_type
    WHEN 'dm_room' THEN (SELECT id FROM dm_rooms WHERE id = r.target_id)
    WHEN 'dm_message' THEN (SELECT room_id FROM dm_messages WHERE id = r.target_id)
  END AS room_id`;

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
  reporterName: row.reporter_name,
  ownerId: row.owner_id,
  ownerName: row.owner_name,
  preview: row.preview,
  roomId: row.room_id,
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
