// 스팸 필터 입력 검사·걸리는지 판단·차단된 댓글 모양 (#329 ②, button_action.md 8-13, 8-15). No Workers imports, so it is unit-tested.
// matchSpam is exported so the guestbook can use the same rule.
import { z } from "zod";
import type { BlockedComment, SpamField, SpamFilters } from "@api/comments";
import { ApiError } from "../http/errors";
import { toManageComment, type ManageCommentRow } from "./manage-comments-schema";

export const SPAM_FIELDS = ["ip", "site", "body", "name"] as const satisfies readonly SpamField[];
/** Values one list may hold. */
export const SPAM_LIST_MAX = 100;
/** Characters of one value: an IPv6 address, an address, a word, a nickname or login id (users.login_id is 3–30). */
export const SPAM_VALUE_MAX: Record<SpamField, number> = { ip: 45, site: 200, body: 50, name: 30 };
/** Rows per page of 차단된 글목록, the same as 댓글 관리. */
export const BLOCKED_PAGE_SIZE = 20;

export const EMPTY_FILTERS: SpamFilters = { ip: [], site: [], body: [], name: [] };

const LABEL: Record<SpamField, string> = { ip: "IP", site: "사이트", body: "본문", name: "이름" };

const list = (field: SpamField) => {
  let value = z.string({ error: `${LABEL[field]} 필터는 글자로 보내 주세요.` }).trim().min(1, `${LABEL[field]} 필터에 빈 값은 넣을 수 없어요.`);
  value = value.max(SPAM_VALUE_MAX[field], `${LABEL[field]} 필터는 ${SPAM_VALUE_MAX[field]}자까지 쓸 수 있어요.`);
  // IPv4 or IPv6 as written (no /24 range or %zone), #375 정민성 리뷰: abc.def·... are refused, not saved to never match.
  const checked =
    field === "ip"
      ? value.pipe(z.union([z.ipv4(), z.ipv6()], { error: "IP 주소 형식이 아니에요." }))
      : value;
  return z
    .array(checked, { error: `${LABEL[field]} 필터를 목록으로 보내 주세요.` })
    .max(SPAM_LIST_MAX, `${LABEL[field]} 필터는 ${SPAM_LIST_MAX}개까지 넣을 수 있어요.`)
    .refine((values) => new Set(values.map((v) => v.toLowerCase())).size === values.length, `${LABEL[field]} 필터에 같은 값을 두 번 넣을 수 없어요.`);
};

/** PUT body: all four lists. A length is counted in UTF-16 units like the other inputs here; Korean and IPs fit either way. */
export const SpamFiltersBody = z.strictObject({ ip: list("ip"), site: list("site"), body: list("body"), name: list("name") });

/** A saved row → the four lists; a missing row, list or broken value counts as empty, so it never blocks by mistake. */
export function parseSavedFilters(saved: string | null | undefined): SpamFilters {
  if (!saved) return { ...EMPTY_FILTERS };
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    return { ...EMPTY_FILTERS };
  }
  const object = (value ?? {}) as Record<string, unknown>;
  const pick = (field: SpamField) => (Array.isArray(object[field]) ? (object[field] as unknown[]).filter((v): v is string => typeof v === "string") : []);
  return { ip: pick("ip"), site: pick("site"), body: pick("body"), name: pick("name") };
}

/** Lower case without http://, https:// and www., so "example.com" also catches "https://www.example.com/a" (팀장 2026-12-10). */
export const withoutScheme = (text: string) => text.toLowerCase().replace(/https?:\/\//g, "").replace(/www\./g, "");

export interface SpamWriter {
  text: string;
  /** CF-Connecting-IP; null when unknown (then the ip list never matches). */
  ip: string | null;
  nickname: string | null;
  loginId: string | null;
}

/** Which lists catch this writing, in SPAM_FIELDS order; empty when none. Case is ignored everywhere. */
export function matchSpam(filters: SpamFilters, writer: SpamWriter): SpamField[] {
  const text = writer.text.toLowerCase();
  const site = withoutScheme(writer.text);
  const names = [writer.nickname, writer.loginId].filter((v): v is string => !!v).map((v) => v.toLowerCase());
  const ip = writer.ip?.trim().toLowerCase() || null;
  const hit: Record<SpamField, boolean> = {
    ip: ip !== null && filters.ip.some((v) => v.toLowerCase() === ip),
    site: filters.site.some((v) => {
      const address = withoutScheme(v.trim());
      return address !== "" && site.includes(address);
    }),
    body: filters.body.some((v) => text.includes(v.toLowerCase())),
    name: filters.name.some((v) => names.includes(v.toLowerCase())),
  };
  return SPAM_FIELDS.filter((field) => hit[field]);
}

/** GET /api/blog/blocked?page= */
export function parseBlockedPage(query: Record<string, unknown>): number {
  const page = query.page ?? "1";
  if (typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page)) {
    throw new ApiError(400, "VALIDATION_FAILED", "페이지(page)는 1 이상의 숫자로 보내 주세요.");
  }
  return Number(page);
}

export interface BlockedCommentRow extends ManageCommentRow {
  spam: string;
}

export function toBlockedComment(row: BlockedCommentRow): BlockedComment {
  let spam: SpamField[] = [];
  try {
    const value: unknown = JSON.parse(row.spam);
    if (Array.isArray(value)) spam = SPAM_FIELDS.filter((field) => value.includes(field));
  } catch {
    spam = [];
  }
  return { ...toManageComment(row), spam };
}

/**
 * 스팸 필터 (#329 ②) for one comment, written or edited: the lists that caught it, or [] when the owner's spamToTrash is
 * off or the writer is the post's owner. The IP is compared, never stored.
 */
export function caughtBy(
  spamToTrash: boolean,
  owner: string,
  me: string,
  savedFilters: string | undefined,
  input: { text: string; ip: string | null; writer?: { nickname: string | null; login_id: string | null } },
): SpamField[] {
  if (!spamToTrash || me === owner) return [];
  return matchSpam(parseSavedFilters(savedFilters), {
    text: input.text,
    ip: input.ip,
    nickname: input.writer?.nickname ?? null,
    loginId: input.writer?.login_id ?? null,
  });
}
