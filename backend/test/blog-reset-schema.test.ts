// 블로그 초기화 입력·지우는 순서 (blog-reset-schema.ts).
import { describe, expect, it } from "vitest";
import { BlogResetBody, chunks, resetStatements } from "../src/routes/blog-reset-schema";

describe("확인 문구", () => {
  it("정확히 '블로그 초기화'만", () => {
    expect(BlogResetBody.safeParse({ confirm: "블로그 초기화" }).success).toBe(true);
    expect(BlogResetBody.safeParse({ confirm: "초기화" }).success).toBe(false);
    expect(BlogResetBody.safeParse({}).success).toBe(false);
    expect(BlogResetBody.safeParse({ confirm: "블로그 초기화", x: 1 }).success).toBe(false);
  });
});

describe("지우는 순서", () => {
  it("없는 표는 건너뜀", () => {
    const sql = resetStatements(new Set()).join("\n");
    expect(sql).not.toContain("post_likes");
    expect(sql).not.toContain("comment_likes");
  });
  it("있는 표는 가리키는 줄부터", () => {
    const list = resetStatements(new Set(["post_likes", "comment_likes", "bookmarks", "post_reads"]));
    const at = (word: string) => list.findIndex((s) => s.includes(`DELETE FROM ${word} `));
    expect(at("comment_likes")).toBeLessThan(at("comments"));
    expect(at("post_likes")).toBeLessThan(at("posts"));
    expect(at("post_media")).toBeLessThan(at("media"));
    expect(at("post_tags")).toBeLessThan(at("posts"));
    expect(at("post_revisions")).toBeGreaterThan(-1);
    expect(at("post_revisions")).toBeLessThan(at("posts"));
    expect(at("user_publish_defaults")).toBeGreaterThan(-1);
    expect(at("comment_spam_filters")).toBeGreaterThan(-1);
    expect(list.every((s) => s.includes("?1"))).toBe(true);
  });
});

it("블로그 프로필 사진 네 칸을 비움(#376)", () => {
  expect(resetStatements(new Set())).toContain(
    "UPDATE blog_profiles SET avatar_media_id = NULL, cover_media_id = NULL, icon_media_id = NULL, favicon_media_id = NULL WHERE user_id = ?1",
  );
});

it("R2는 1000개씩", () => {
  expect(chunks(Array.from({ length: 2001 }, (_, i) => i)).map((c) => c.length)).toEqual([1000, 1000, 1]);
});
