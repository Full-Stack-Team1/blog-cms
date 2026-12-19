// 핫토픽 · 이달의 블로그 (home-schema.ts).
import { describe, expect, it } from "vitest";
import {
  hotTopicPostIds, keepOpenHotTopics, keepOpenMonthly, monthRangeUtc, monthlyPostIds, parseMonth, toHotTopics, toMonthlyBlogs, type HotRow,
} from "../src/routes/home-schema";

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
    [{ author_id: "b", id: "x", title: "남의 글", excerpt: "", cover: null }],
  );
  expect(out[0].topPost).toBeNull();
  expect(out[0].photos.map((p) => p.postId)).toEqual(["p1", "p2", "p3"]);
  expect(out[0].intro).toBe("");
});

it("이달의 블로그 표지는 그 블로그의 인기 글", () => {
  const blog = { user_id: "a", nickname: "닉", login_id: "nick", title: null, intro: null, post_count: 1, month_posts: 1 };
  const top = { author_id: "a", id: "p1", title: "인기 글", excerpt: "본문", cover: "m1" };
  expect(toMonthlyBlogs([blog], [], [top])[0].topPost).toEqual({ id: "p1", title: "인기 글", excerpt: "본문", photo: "/api/media/m1" });
  expect(toMonthlyBlogs([blog], [], [{ ...top, cover: null }])[0].topPost?.photo).toBeNull();
});

describe("캐시에서 꺼낸 첫 화면 목록 다시 거르기", () => {
  const post = (id: string) => ({ id, title: id, excerpt: "", photo: null, author: { id: "a", nickname: null, loginId: null }, publishedAt: "" });
  it("핫토픽: 공개가 아닌 글을 빼고, 글이 남지 않은 주제도 뺀다", () => {
    const topics = [{ topic: "여행", posts: [post("p1"), post("p2")] }, { topic: "요리", posts: [post("p3")] }];
    expect(hotTopicPostIds(topics)).toEqual(["p1", "p2", "p3"]);
    const out = keepOpenHotTopics(topics, new Set(["p2"]));
    expect(out.map((t) => [t.topic, t.posts.map((p) => p.id)])).toEqual([["여행", ["p2"]]]);
  });
  it("이달의 블로그: 공개가 아닌 글의 사진만 빼고 블로그는 남긴다", () => {
    const blogs = [{ userId: "a", nickname: null, loginId: null, blogTitle: null, intro: "", postCount: 2, monthPosts: 2,
      photos: [{ postId: "p1", url: "/api/media/m1" }, { postId: "p2", url: "/api/media/m2" }],
      topPost: { id: "p3", title: "인기 글", excerpt: "", photo: null } }];
    expect(monthlyPostIds(blogs)).toEqual(["p1", "p2", "p3"]);
    expect(keepOpenMonthly(blogs, new Set(["p3"]))[0].topPost?.id).toBe("p3");
    expect(keepOpenMonthly(blogs, new Set(["p1"]))[0].topPost).toBeNull();
    expect(keepOpenMonthly(blogs, new Set(["p1"]))[0].photos.map((p) => p.postId)).toEqual(["p1"]);
    expect(keepOpenMonthly(blogs, new Set())[0].photos).toEqual([]);
  });
});
