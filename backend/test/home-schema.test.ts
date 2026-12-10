// 핫토픽 · 이달의 블로그 (home-schema.ts).
import { describe, expect, it } from "vitest";
import { monthRangeUtc, parseMonth, toHotTopics, toMonthlyBlogs, type HotRow } from "../src/routes/home-schema";

describe("이달의 블로그 달", () => {
  it("없으면 한국 시각의 이번 달", () => {
    expect(parseMonth(undefined, new Date("2026-11-30T16:00:00Z"))).toBe("2026-12");
    expect(parseMonth(undefined, new Date("2026-11-30T14:00:00Z"))).toBe("2026-11");
  });
  it("YYYY-MM만", () => {
    expect(parseMonth("2026-02")).toBe("2026-02");
    expect(() => parseMonth("2026-13")).toThrow();
    expect(() => parseMonth("2026-2")).toThrow();
    expect(() => parseMonth(["2026-02"])).toThrow();
  });
  it("한국 달 범위를 UTC로", () => {
    expect(monthRangeUtc("2026-12")).toEqual(["2026-11-30T15:00:00.000Z", "2026-12-31T15:00:00.000Z"]);
    expect(monthRangeUtc("2026-01")[0]).toBe("2025-12-31T15:00:00.000Z");
  });
});

it("핫토픽은 주제별로 묶고 순서 유지", () => {
  const row = (topic: string, id: string, cover: string | null): HotRow => ({ topic, id, title: id, excerpt: "", cover, author_id: "a", nickname: "닉", login_id: "nick", published_at: "t" });
  const out = toHotTopics([row("여행", "1", "m1"), row("여행", "2", null), row("요리", "3", null)]);
  expect(out.map((t) => [t.topic, t.posts.map((p) => p.id)])).toEqual([["여행", ["1", "2"]], ["요리", ["3"]]]);
  expect(out[0].posts[0].photo).toBe("/api/media/m1");
  expect(out[0].posts[1].photo).toBeNull();
});

it("이달의 블로그 사진은 그 블로그 것만 3장까지", () => {
  const out = toMonthlyBlogs(
    [{ user_id: "a", nickname: "닉", login_id: "nick", title: null, intro: null, post_count: 5, month_posts: 2 }],
    [1, 2, 3, 4].map((i) => ({ author_id: "a", id: `p${i}`, cover: `m${i}` })).concat([{ author_id: "b", id: "x", cover: "y" }]),
  );
  expect(out[0].photos.map((p) => p.postId)).toEqual(["p1", "p2", "p3"]);
  expect(out[0].intro).toBe("");
});
