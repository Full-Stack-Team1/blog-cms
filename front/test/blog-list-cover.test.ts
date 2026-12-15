// 내 블로그 목록의 대표 사진: 서버 목록의 coverPhotoId를 바로 보인다(전에는 글을 한 번 열어야 사진이 나왔다).
import { afterEach, expect, it, vi } from "vitest";
import { ME, POSTS } from "../src/dummy/blog";
import { loadMyPosts, loadSession, serverUser } from "../src/utils/server-data";

afterEach(() => vi.unstubAllGlobals());

it("새로 읽은 내 글 목록에 대표 사진이 있고, 사진 없는 글에는 없다", async () => {
  const ME_ID = "3f9a2c1b-0000-4000-8000-0000000000aa";
  const row = (n: number, coverPhotoId: string | null) => ({ id: `3f9a2c1b-0000-4000-8000-00000000000${n}`, title: `글 ${n}`, excerpt: "본문", visibility: "private", publishedAt: "2026-12-12T00:00:00.000Z", categoryId: null, slug: null, coverPhotoId });
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const path = String(input);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/me") return json(200, { data: { id: ME_ID, loginId: "cover", nickname: "사진", email: null } });
    if (path.startsWith(`/api/blogs/${ME_ID}/posts`)) return json(200, { data: [row(1, "cover-1"), row(2, null)], nextCursor: null });
    return json(404, { error: { code: "NOT_FOUND", message: "없음" } });
  }));
  // 없는 읽기는 몇 초씩 다시 시도한다. 이 검사와 관계없으니 끝까지 기다리지 않고 목록만 새로 읽는다.
  void loadSession();
  await vi.waitFor(() => expect(serverUser(ME)).toBe(ME_ID));
  await loadMyPosts();
  const photos = (title: string) => POSTS.find((p) => p.title === title)?.photos;
  expect(photos("글 1")).toEqual(["/api/media/cover-1"]);
  expect(photos("글 2")).toEqual([]);
});
