// 팀블로그 API (button_action.md 8-13 팀블로그, 팀장 2026-12-11). Types in /api/blog-members.ts.
// teamRouter is mounted at /api/blog/members (my blog's team: list, invite, change role, remove) and myTeamsRouter at
// /api/me/teams (invitations to me and teams I am in: accept, decline or leave). blog_members (0019).
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { TeamMember, TeamRemoved } from "@api/blog-members";
import { requireUser } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  TEAM_MAX, TeamInviteBody, TeamRoleBody, alreadyMember, inviteSelf, inviteeNotFound, memberNotFound, parseMemberId, sortMembers,
  teamFull, teamNotFound, toMyTeam, toTeamMember, type MemberRow, type MyTeamRow,
} from "./blog-members-schema";

/** Published, live posts of a user (their own blog), as the 작성글 number. */
const POSTS_OF = (col: string) =>
  `(SELECT count(*) FROM posts p WHERE p.author_id = ${col} AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.kind = 'post')`;

const MEMBER = `SELECT m.user_id, u.nickname, u.login_id, m.role, m.status, ${POSTS_OF("m.user_id")} AS posts, m.invited_at, m.joined_at
  FROM blog_members m JOIN users u ON u.id = m.user_id`;

export const teamRouter = Router();

teamRouter.get("/", async (_req, res) => {
  const me = requireUser(res);
  const [owner, members] = await env.DB.batch([
    env.DB.prepare(
      `SELECT u.id AS user_id, u.nickname, u.login_id, 'owner' AS role, 'active' AS status, ${POSTS_OF("u.id")} AS posts,
              NULL AS invited_at, u.created_at AS joined_at FROM users u WHERE u.id = ?`,
    ).bind(me),
    env.DB.prepare(`${MEMBER} WHERE m.blog_id = ?`).bind(me),
  ]);
  const rows = [...(owner.results as MemberRow[]), ...(members.results as MemberRow[])];
  ok(res, sortMembers(rows.map(toTeamMember)));
});

teamRouter.post("/invite", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { loginId, role = "editor" } = parseInput(TeamInviteBody, req.body);
  const [who, count] = await env.DB.batch([
    env.DB.prepare(`SELECT id, nickname, login_id, ${POSTS_OF("id")} AS posts FROM users WHERE login_id = ?`).bind(loginId),
    env.DB.prepare("SELECT count(*) AS n FROM blog_members WHERE blog_id = ?").bind(me),
  ]);
  const user = (who.results as { id: string; nickname: string | null; login_id: string | null; posts: number }[])[0];
  if (!user) throw inviteeNotFound();
  if (user.id === me) throw inviteSelf();
  if (((count.results as { n: number }[])[0]?.n ?? 0) >= TEAM_MAX) throw teamFull();
  const invitedAt = new Date().toISOString();
  const data: TeamMember = {
    userId: user.id, nickname: user.nickname, loginId: user.login_id, role, status: "invited", posts: user.posts ?? 0, invitedAt, joinedAt: null,
  };
  // One statement: not already in the team, and still under TEAM_MAX when it runs.
  const insert = env.DB.prepare(
    `INSERT INTO blog_members (blog_id, user_id, role, status, invited_at)
     SELECT ?, ?, ?, 'invited', ?
      WHERE NOT EXISTS (SELECT 1 FROM blog_members WHERE blog_id = ? AND user_id = ?)
        AND (SELECT count(*) FROM blog_members WHERE blog_id = ?) < ?`,
  ).bind(me, user.id, role, invitedAt, me, user.id, me, TEAM_MAX);
  if (!(await saveOnce(res, [insert], data, { status: 201 }))) {
    const taken = await env.DB.prepare("SELECT 1 AS ok FROM blog_members WHERE blog_id = ? AND user_id = ?").bind(me, user.id).first();
    throw taken ? alreadyMember() : teamFull();
  }
});

teamRouter.patch("/:userId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const userId = parseMemberId(String(req.params.userId));
  const { role } = parseInput(TeamRoleBody, req.body);
  const row = await env.DB.prepare(`${MEMBER} WHERE m.blog_id = ? AND m.user_id = ?`).bind(me, userId).first<MemberRow>();
  if (!row) throw memberNotFound();
  const write = env.DB.prepare("UPDATE blog_members SET role = ? WHERE blog_id = ? AND user_id = ?").bind(role, me, userId);
  if (!(await saveOnce(res, [write], toTeamMember({ ...row, role })))) throw memberNotFound();
});

teamRouter.delete("/:userId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const userId = parseMemberId(String(req.params.userId));
  const data: TeamRemoved = { removed: true };
  const write = env.DB.prepare("DELETE FROM blog_members WHERE blog_id = ? AND user_id = ?").bind(me, userId);
  if (!(await saveOnce(res, [write], data))) throw memberNotFound();
});

const MY_TEAM = `SELECT m.blog_id, bp.title, u.nickname AS owner_nickname, m.role, m.status, m.invited_at, m.joined_at
  FROM blog_members m JOIN users u ON u.id = m.blog_id LEFT JOIN blog_profiles bp ON bp.user_id = m.blog_id`;

export const myTeamsRouter = Router();

myTeamsRouter.get("/", async (_req, res) => {
  const me = requireUser(res);
  const { results } = await env.DB.prepare(
    `${MY_TEAM} WHERE m.user_id = ? ORDER BY m.status = 'active', coalesce(m.joined_at, m.invited_at) DESC, m.blog_id`,
  )
    .bind(me)
    .all<MyTeamRow>();
  ok(res, results.map(toMyTeam));
});

myTeamsRouter.post("/:blogId/accept", idempotent, async (req, res) => {
  const me = requireUser(res);
  const blogId = parseMemberId(String(req.params.blogId), teamNotFound);
  const row = await env.DB.prepare(`${MY_TEAM} WHERE m.user_id = ? AND m.blog_id = ? AND m.status = 'invited'`).bind(me, blogId).first<MyTeamRow>();
  if (!row) throw teamNotFound();
  const joinedAt = new Date().toISOString();
  const write = env.DB.prepare("UPDATE blog_members SET status = 'active', joined_at = ? WHERE blog_id = ? AND user_id = ? AND status = 'invited'")
    .bind(joinedAt, blogId, me);
  if (!(await saveOnce(res, [write], toMyTeam({ ...row, status: "active", joined_at: joinedAt })))) throw teamNotFound();
});

myTeamsRouter.delete("/:blogId", idempotent, async (req, res) => {
  const me = requireUser(res);
  const blogId = parseMemberId(String(req.params.blogId), teamNotFound);
  const data: TeamRemoved = { removed: true };
  const write = env.DB.prepare("DELETE FROM blog_members WHERE blog_id = ? AND user_id = ?").bind(blogId, me);
  if (!(await saveOnce(res, [write], data))) throw teamNotFound();
});
