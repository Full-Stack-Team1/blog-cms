// @vitest-environment jsdom
// 목록에서 처음 보는 회원들의 프로필 사진을 한 번에 묻는다 (GET /api/avatars, utils/server-data.ts knowUser).
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/utils/local-auth", async (original) => ({ ...(await original<object>()), usesLocalAuth: () => false }));
const { DEFAULT_AVATAR, USERS } = await import("@/dummy/blog");
const { knowUser } = await import("@/utils/server-data");

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
afterEach(() => vi.unstubAllGlobals());

it("여러 명을 한 요청으로 묻고, 사진을 올린 회원만 바꾼다", async () => {
  const fetched = vi.fn(async (_url: string) => new Response(JSON.stringify({ data: { items: [{ userId: A, image: "m1" }] } }), { headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetched);
  knowUser(A, "하루여행");
  knowUser(B, "모델탐구");
  knowUser(A, "하루여행");
  expect(USERS[A].avatar).toBe(DEFAULT_AVATAR);
  await vi.waitFor(() => expect(USERS[A].avatar).toBe("/api/media/m1"));
  expect(USERS[B].avatar).toBe(DEFAULT_AVATAR);
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(String(fetched.mock.calls[0][0])).toContain(`/api/avatars?ids=${A},${B}`);
});
