// 운영자 쪽지 (api/admin-notes.ts) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { OperatorNote } from "@api/admin-notes";
import { ApiError } from "../http/errors";

export const NOTE_TITLE_MAX = 100;
export const NOTE_BODY_MAX = 2000;
export const NOTE_RECIPIENTS_MAX = 500;
export const NOTES_LIMIT = 50;

const UserId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, { message: "회원 id가 올바르지 않습니다." });
const text = (label: string, max: number) =>
  z
    .string({ message: `${label}을 적어 주세요.` })
    .trim()
    .min(1, { message: `${label}을 적어 주세요.` })
    .max(max, { message: `${label}은 ${max}자까지 쓸 수 있어요.` });

export const SendNoteBody = z.strictObject({
  title: text("제목", NOTE_TITLE_MAX),
  body: text("내용", NOTE_BODY_MAX),
  userIds: z
    .array(UserId, { message: "받는 사람(userIds)을 골라 주세요." })
    .min(1, { message: "받는 사람을 한 명 이상 골라 주세요." })
    .max(NOTE_RECIPIENTS_MAX, { message: `받는 사람은 한 번에 ${NOTE_RECIPIENTS_MAX}명까지 고를 수 있어요.` })
    .transform((ids) => [...new Set(ids)]),
});

export const noRecipients = () => new ApiError(400, "VALIDATION_FAILED", "받는 사람을 찾을 수 없어요. 다시 골라 주세요.");

/** ?userId= (없으면 undefined). */
export function parseNotesQuery(query: Record<string, unknown>): string | undefined {
  const v = query.userId;
  if (v === undefined || v === "") return undefined;
  if (typeof v !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) throw new ApiError(400, "VALIDATION_FAILED", "회원 id가 올바르지 않습니다.");
  return v;
}

export interface OperatorNoteRow {
  id: string;
  title: string;
  body: string;
  sender_name: string | null;
  recipient_count: number;
  created_at: string;
  read_at?: string | null;
}

export const toOperatorNote = (r: OperatorNoteRow): OperatorNote => ({
  id: r.id,
  title: r.title,
  body: r.body,
  senderName: r.sender_name,
  recipientCount: r.recipient_count,
  createdAt: r.created_at,
  ...(r.read_at === undefined ? {} : { readAt: r.read_at }),
});
