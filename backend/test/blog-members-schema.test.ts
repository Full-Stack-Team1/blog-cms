// 팀블로그 입력·답 모양 (팀장 2026-12-11).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { TeamInviteBody, TeamRoleBody, parseMemberId, sortMembers, toMyTeam, toTeamMember } from "../src/routes/blog-members-schema";
import type { TeamMember } from "@api/blog-members";

const refused = (schema: Parameters<typeof parseInput>[0], body: unknown) => { try { parseInput(schema, body); return false; } catch { return true; } };

describe("초대·권한 입력", () => {
  it("아이디는 앞뒤 공백을 지우고 소문자로, 권한은 기본 편집자", () => {
    expect(parseInput(TeamInviteBody, { loginId: "  Hana01 " })).toEqual({ loginId: "hana01" });
    expect(parseInput(TeamInviteBody, { loginId: "hana01", role: "manager" })).toEqual({ loginId: "hana01", role: "manager" });
  });
  it("짧은·긴 아이디, 모르는 권한·칸은 400", () => {
    for (const body of [{ loginId: "ab" }, { loginId: "a".repeat(31) }, { loginId: "hana01", role: "owner" }, { loginId: "hana01", email: "x" }, {}]) {
      expect(refused(TeamInviteBody, body), JSON.stringify(body)).toBe(true);
    }
    expect(refused(TeamRoleBody, { role: "editor" })).toBe(false);
    expect(refused(TeamRoleBody, { role: "owner" })).toBe(true);
  });
  it("경로의 id가 이상하면 404", () => {
    expect(parseMemberId("u_1-a")).toBe("u_1-a");
    expect(() => parseMemberId("a/b")).toThrow(ApiError);
  });
});

describe("목록 모양", () => {
  const m = (userId: string, role: TeamMember["role"], status: TeamMember["status"], at: string): TeamMember => ({
    userId, nickname: userId, loginId: userId, role, status, posts: 0, invitedAt: at, joinedAt: status === "active" ? at : null,
  });
  it("소유자 → 활동 중 → 초대 중, 각각 오래된 순", () => {
    const sorted = sortMembers([m("c", "editor", "invited", "2026-12-01"), m("b", "editor", "active", "2026-12-05"), m("o", "owner", "active", "2026-10-30"), m("a", "manager", "active", "2026-12-02")]);
    expect(sorted.map((x) => x.userId)).toEqual(["o", "a", "b", "c"]);
  });
  it("줄 → 답", () => {
    expect(toTeamMember({ user_id: "u", nickname: "하나", login_id: "hana", role: "editor", status: "invited", posts: 3, invited_at: "t", joined_at: null }))
      .toEqual({ userId: "u", nickname: "하나", loginId: "hana", role: "editor", status: "invited", posts: 3, invitedAt: "t", joinedAt: null });
    expect(toMyTeam({ blog_id: "b", title: null, owner_nickname: "주인", role: "manager", status: "active", invited_at: "t", joined_at: "j" }))
      .toEqual({ blogId: "b", title: null, ownerNickname: "주인", role: "manager", status: "active", invitedAt: "t", joinedAt: "j" });
  });
});
