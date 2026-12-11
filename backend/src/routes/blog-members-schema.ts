// 팀블로그 inputs and answers (button_action.md 8-13 팀블로그, 팀장 2026-12-11). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { MyTeam, TeamMember, TeamRole, TeamStatus } from "@api/blog-members";
import { ApiError } from "../http/errors";
import { LOGIN_ID_MAX, LOGIN_ID_MIN } from "./auth-schema";

/** Members and invitations one blog may have, besides the owner. */
export const TEAM_MAX = 20;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const memberNotFound = () => new ApiError(404, "NOT_FOUND", "팀원을 찾을 수 없어요.");
export const teamNotFound = () => new ApiError(404, "NOT_FOUND", "초대받았거나 참여 중인 팀블로그를 찾을 수 없어요.");
export const inviteeNotFound = () => new ApiError(404, "NOT_FOUND", "그 아이디의 사용자를 찾을 수 없어요.");
export const inviteSelf = () => new ApiError(400, "VALIDATION_FAILED", "나 자신은 초대할 수 없어요.");
export const alreadyMember = () => new ApiError(409, "CONFLICT", "이미 초대했거나 팀원인 사용자예요.");
export const teamFull = () => new ApiError(409, "CONFLICT", `팀원은 초대 중인 사람까지 ${TEAM_MAX}명까지예요.`);

const Role = z.enum(["manager", "editor"], { error: "권한은 manager(관리자) 또는 editor(편집자)로 보내 주세요." });

export const TeamInviteBody = z.strictObject({
  loginId: z
    .string({ error: "초대할 아이디를 보내 주세요." })
    .trim()
    .toLowerCase()
    .min(LOGIN_ID_MIN, `아이디는 ${LOGIN_ID_MIN}자 이상이에요.`)
    .max(LOGIN_ID_MAX, `아이디는 ${LOGIN_ID_MAX}자까지예요.`),
  role: Role.optional(),
});

export const TeamRoleBody = z.strictObject({ role: Role });

/** A user id from the path; anything else is the same 404 as a missing member. */
export function parseMemberId(value: string, notFound: () => ApiError = memberNotFound): string {
  if (!ID_PATTERN.test(value)) throw notFound();
  return value;
}

export interface MemberRow {
  user_id: string;
  nickname: string | null;
  login_id: string | null;
  role: TeamRole;
  status: TeamStatus;
  posts: number;
  invited_at: string | null;
  joined_at: string | null;
}

export const toTeamMember = (r: MemberRow): TeamMember => ({
  userId: r.user_id, nickname: r.nickname, loginId: r.login_id, role: r.role, status: r.status, posts: r.posts ?? 0,
  invitedAt: r.invited_at, joinedAt: r.joined_at,
});

const ORDER: Record<string, number> = { "owner/active": 0, "manager/active": 1, "editor/active": 1, "manager/invited": 2, "editor/invited": 2 };
/** The owner, then active members, then invitations; oldest first within each. */
export function sortMembers(list: TeamMember[]): TeamMember[] {
  const when = (m: TeamMember) => m.joinedAt ?? m.invitedAt ?? "";
  return [...list].sort((a, b) => (ORDER[`${a.role}/${a.status}`] ?? 3) - (ORDER[`${b.role}/${b.status}`] ?? 3) || when(a).localeCompare(when(b)));
}

export interface MyTeamRow {
  blog_id: string;
  title: string | null;
  owner_nickname: string | null;
  role: "manager" | "editor";
  status: TeamStatus;
  invited_at: string;
  joined_at: string | null;
}

export const toMyTeam = (r: MyTeamRow): MyTeam => ({
  blogId: r.blog_id, title: r.title, ownerNickname: r.owner_nickname, role: r.role, status: r.status, invitedAt: r.invited_at, joinedAt: r.joined_at,
});
