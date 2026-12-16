// 블로그 홈에 운영자가 고른 글(#434): PUT 본문 검사, 저장된 줄 → 홈·운영자 응답 모양.
import { describe, expect, it } from "vitest";
import { PutHomePicksBody, pickedPostIds, toAdminHomePicks, toHomePicks, type PickRow } from "../src/routes/home-picks-schema";

const message = (body: unknown) => PutHomePicksBody.safeParse(body).error?.issues[0]?.message;
const col = (kind: string, n: number, title = "묶음") => ({ kind, title, lead: "", postIds: Array.from({ length: n }, (_, i) => `p${i}`) });

describe("PUT /api/admin/home-picks 본문", () => {
  it("오늘의 블로그 5개까지, 핫토픽 묶음 글 4개까지, FOCUS 5개까지", () => {
    expect(PutHomePicksBody.safeParse({ featured: ["a", "b"], collections: [col("hot", 3), col("focus", 5)] }).success).toBe(true);
    expect(message({ featured: ["a", "b", "c", "d", "e", "f"], collections: [] })).toBe("오늘의 블로그는 5개까지 고를 수 있어요.");
    expect(message({ featured: [], collections: [col("hot", 5)] })).toBe("핫토픽 묶음에는 글을 4개까지 넣을 수 있어요.");
    expect(message({ featured: [], collections: [col("focus", 6)] })).toBe("FOCUS 묶음에는 글을 5개까지 넣을 수 있어요.");
  });
  it("빈 묶음·빈 제목·같은 글 두 번·묶음 6개는 거절", () => {
    expect(message({ featured: [], collections: [col("hot", 0)] })).toBe("묶음마다 글을 하나 이상 넣어 주세요.");
    expect(message({ featured: [], collections: [col("hot", 1, "  ")] })).toBe("묶음 제목을 적어 주세요.");
    expect(message({ featured: ["a", "a"], collections: [] })).toBe("같은 글을 두 번 고를 수 없어요.");
    expect(message({ featured: [], collections: Array.from({ length: 6 }, () => col("focus", 1)) })).toBe("FOCUS 묶음은 5개까지 만들 수 있어요.");
  });
  it("검사할 글 id는 겹치지 않게 모은다", () => {
    expect(pickedPostIds(PutHomePicksBody.parse({ featured: ["p0"], collections: [col("hot", 2)] }))).toEqual(["p0", "p1"]);
  });
});

const row = (slot: string, id: string, open = 1, kind: "hot" | "focus" | null = null): PickRow => ({
  slot, kind, title: kind ? `${slot} 제목` : null, lead: kind === "focus" ? "설명" : kind ? "" : null, id, post_title: `글 ${id}`, excerpt: "요약",
  cover: "m1", author_id: "u1", nickname: "별명", login_id: "id1", published_at: "2026-12-12", open,
});

describe("응답 모양", () => {
  const rows = [row("featured", "a"), row("featured", "b", 0), row("c1", "x", 1, "hot"), row("c2", "y", 0, "focus"), row("c3", "z", 1, "focus")];
  it("홈: 공개 글만, 글이 다 빠진 묶음은 없음", () => {
    const picks = toHomePicks(rows);
    expect(picks.featured.map((p) => p.id)).toEqual(["a"]);
    expect(picks.featured[0].photo).toBe("/api/media/m1");
    expect(picks.hot).toEqual([{ title: "c1 제목", lead: "", posts: [expect.objectContaining({ id: "x" })] }]);
    expect(picks.focus.map((c) => c.title)).toEqual(["c3 제목"]);
  });
  it("운영자: 고른 글 모두, 공개 아님 표시", () => {
    const admin = toAdminHomePicks(rows);
    expect(admin.featured).toEqual([{ id: "a", title: "글 a", authorName: "별명", open: true }, { id: "b", title: "글 b", authorName: "별명", open: false }]);
    expect(admin.collections.map((c) => `${c.kind}:${c.title}:${c.posts.length}`)).toEqual(["hot:c1 제목:1", "focus:c2 제목:1", "focus:c3 제목:1"]);
  });
});
