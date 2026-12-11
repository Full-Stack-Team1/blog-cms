// 문의하기·고객센터 (api/support.ts, #435) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { SupportMessage, SupportStatus, SupportThread } from "@api/support";
import { ApiError } from "../http/errors";

export const SUPPORT_SUBJECT_MAX = 100;
export const SUPPORT_BODY_MAX = 2000;
export const ADMIN_SUPPORT_PAGE_SIZE = 20;
export const MY_SUPPORT_MAX = 100;

export const threadNotFound = () => new ApiError(404, "NOT_FOUND", "문의를 찾을 수 없어요.");
export const threadClosed = () => new ApiError(409, "CONFLICT", "닫힌 문의예요. 새 문의를 남겨 주세요.");

const text = (name: string, max: number) =>
  z
    .string({ message: `${name}을 적어 주세요.` })
    .transform((s) => s.trim())
    .pipe(z.string().min(1, `${name}을 적어 주세요.`).max(max, `${name}은 ${max}자까지 쓸 수 있어요.`));

export const NewThreadBody = z.strictObject({ subject: text("제목", SUPPORT_SUBJECT_MAX), body: text("내용", SUPPORT_BODY_MAX) });
export const MessageBody = z.strictObject({ body: text("내용", SUPPORT_BODY_MAX) });
export const StatusBody = z.strictObject({ status: z.enum(["closed", "open"], { message: "상태(status)는 closed나 open으로 보내 주세요." }) });

/** ?status= of the admin list: one status or all. */
export function parseStatusFilter(value: unknown): SupportStatus | "all" {
  if (value === undefined || value === "") return "open";
  if (value === "open" || value === "answered" || value === "closed" || value === "all") return value;
  throw new ApiError(400, "VALIDATION_FAILED", "status는 open, answered, closed, all 중 하나로 보내 주세요.");
}

/** Ids made by crypto.randomUUID(); anything else is 404 without a query. */
export function parseThreadId(value: string): string {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(value)) throw threadNotFound();
  return value;
}

export interface ThreadRow {
  id: string;
  user_id: string;
  nickname: string | null;
  login_id: string | null;
  subject: string;
  status: SupportStatus;
  created_at: string;
  last_message_at: string;
  /** 1 when the viewer has something unread */
  unread: number;
}
export interface MessageRow {
  id: string;
  from_staff: number;
  body: string;
  created_at: string;
}

/** SQL for `unread` from the member's side (a staff message after user_read_at) or the staff's (a member message after staff_read_at). */
export const unreadSql = (side: "user" | "staff") =>
  `EXISTS (SELECT 1 FROM support_messages m WHERE m.thread_id = t.id AND m.from_staff = ${side === "user" ? 1 : 0}
     AND (t.${side}_read_at IS NULL OR m.created_at > t.${side}_read_at))`;

export const toThread = (r: ThreadRow): SupportThread => ({
  id: r.id,
  subject: r.subject,
  status: r.status,
  createdAt: r.created_at,
  lastMessageAt: r.last_message_at,
  unread: r.unread === 1,
  userId: r.user_id,
  userName: r.nickname ?? r.login_id,
});

export const toMessage = (r: MessageRow): SupportMessage => ({ id: r.id, fromStaff: r.from_staff === 1, body: r.body, createdAt: r.created_at });
