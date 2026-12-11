// 팀블로그 (button_action.md 8-13 팀블로그, 팀장 2026-12-11). Mounted at /api/blog/members (my blog's team) and /api/me/teams
// (teams that invited me or that I joined). Only the owner invites, changes roles and removes; the invited person accepts
// or declines, and a member can leave.

/** owner = the blog's owner (not a row); manager = 관리자; editor = 편집자. */
export type TeamRole = "owner" | "manager" | "editor";
/** invited = waiting for the person's answer; active = 활동 중. */
export type TeamStatus = "invited" | "active";

/** One row of 팀블로그's member list. */
export interface TeamMember {
  userId: string;
  nickname: string | null;
  loginId: string | null;
  role: TeamRole;
  status: TeamStatus;
  /** Their published posts (their own blog). */
  posts: number;
  invitedAt: string | null;
  /** When they accepted; the owner's is their sign-up day. */
  joinedAt: string | null;
}

/** GET /api/blog/members → data: the owner first, then active members, then invitations (each oldest first). */
export type TeamMemberList = TeamMember[];

/** POST /api/blog/members/invite (Idempotency-Key) → 201 data: TeamMember (status invited). */
export interface TeamInviteBody {
  /** The person's 아이디 (login id). */
  loginId: string;
  role?: "manager" | "editor";
}

/** PATCH /api/blog/members/:userId (Idempotency-Key) → data: TeamMember. */
export interface TeamRoleBody {
  role: "manager" | "editor";
}

/** DELETE /api/blog/members/:userId (owner: remove or cancel an invitation) → data: { removed: true }. */
export interface TeamRemoved {
  removed: true;
}

/** One team in GET /api/me/teams. */
export interface MyTeam {
  blogId: string;
  title: string | null;
  ownerNickname: string | null;
  role: "manager" | "editor";
  status: TeamStatus;
  invitedAt: string;
  joinedAt: string | null;
}

/**
 * GET /api/me/teams → data: MyTeam[] (invitations first). POST /api/me/teams/:blogId/accept → data: MyTeam.
 * DELETE /api/me/teams/:blogId → data: { removed: true } (declines an invitation or leaves a team).
 */
export type MyTeamList = MyTeam[];
