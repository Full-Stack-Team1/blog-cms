// 운영자 댓글 관리·금칙어 (api/admin-moderation.ts, #436) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { AdminCommentItem, AdminCommentKind } from "@api/admin-moderation";
import { ApiError } from "../http/errors";

export const BANNED_MAX = 200;
export const BANNED_WORD_MAX = 30;
export const ADMIN_COMMENTS_PAGE_SIZE = 20;
const QUERY_MAX = 50;

const badQuery = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);
export const commentGone = () => new ApiError(404, "NOT_FOUND", "이미 바뀌었거나 없는 글이에요. 목록을 새로 불러와 주세요.");
export const bannedWordUsed = (word: string) => new ApiError(400, "VALIDATION_FAILED", `쓸 수 없는 말이 들어 있어요: ${word}`);

/** Lower-cased, trimmed, duplicates dropped (first kept). */
export const BannedWordsBody = z.strictObject({
  words: z
    .array(
      z.string({ message: "금칙어는 글자로 보내 주세요." }).transform((s) => s.trim().toLowerCase())
        .pipe(z.string().min(1, "빈 금칙어는 넣을 수 없어요.").max(BANNED_WORD_MAX, `금칙어는 ${BANNED_WORD_MAX}자까지예요.`)),
      { message: "금칙어 목록(words)을 보내 주세요." },
    )
    .transform((words) => [...new Set(words)])
    .pipe(z.array(z.string()).max(BANNED_MAX, `금칙어는 ${BANNED_MAX}개까지 넣을 수 있어요.`)),
});

/** The first banned word found in any of the texts (case ignored), or null. */
export function findBanned(words: readonly string[], texts: readonly (string | null | undefined)[]): string | null {
  if (!words.length) return null;
  const hay = texts.filter((t): t is string => !!t).map((t) => t.toLowerCase());
  return words.find((w) => hay.some((t) => t.includes(w))) ?? null;
}

export function parseKind(value: string): AdminCommentKind {
  if (value === "comment" || value === "guestbook") return value;
  throw badQuery("kind는 comment나 guestbook으로 보내 주세요.");
}
export function parseState(value: unknown): "live" | "deleted" {
  if (value === undefined || value === "" || value === "live") return "live";
  if (value === "deleted") return "deleted";
  throw badQuery("state는 live나 deleted로 보내 주세요.");
}
export function parseQuery(value: unknown): string {
  const q = typeof value === "string" ? value.trim() : "";
  if (q.length > QUERY_MAX) throw badQuery(`찾을 말은 ${QUERY_MAX}자까지예요.`);
  return q;
}
/** For LIKE … ESCAPE '\\'. */
export const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
export function parseCommentKey(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw commentGone();
  return value;
}

export interface AdminCommentRow {
  id: string;
  text: string;
  created_at: string;
  user_id: string;
  author_nickname: string | null;
  author_login: string | null;
  target_id: string;
  target_name: string | null;
  deleted_at: string | null;
  deleted_by_nickname: string | null;
  deleted_by_login: string | null;
}

export const toAdminComment = (kind: AdminCommentKind, r: AdminCommentRow): AdminCommentItem => ({
  id: r.id,
  kind,
  text: r.text,
  createdAt: r.created_at,
  authorId: r.user_id,
  authorName: r.author_nickname ?? r.author_login,
  targetId: r.target_id,
  targetName: r.target_name,
  deletedAt: r.deleted_at,
  deletedByName: r.deleted_at ? (r.deleted_by_nickname ?? r.deleted_by_login) : null,
});
