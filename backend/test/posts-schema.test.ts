// 글 발행·고치기·지우기 입력 검사와 글 응답 모양 (button_action.md 1-3, 8-1, 8-4, #75).
import { describe, expect, it } from "vitest";
import type { TipTapDoc } from "@api/posts";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  DELETE_IDS_MAX,
  DeletePostsBody,
  PostEditBody,
  PublishBody,
  canRead,
  parsePostId,
  photoIds,
  postNotFound,
  postUrl,
  toPost,
  type PostRow,
} from "../src/routes/posts-schema";

const photo = (id: string) => ({ type: "image", attrs: { src: `photo:${id}`, alt: "사진" } });
const text = (t: string) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
const doc = (...content: object[]): TipTapDoc => ({ type: "doc", content }) as TipTapDoc;

const base = { title: "제목", doc: doc(text("본문")), visibility: "public" };

/** The messages of the 400 answer, or [] when the body passes. */
const messagesOf = (schema: Parameters<typeof parseInput>[0], body: unknown): string[] => {
  try {
    parseInput(schema, body);
    return [];
  } catch (error) {
    if (error instanceof ApiError) return (error.extra?.fields as { message: string }[]).map((f) => f.message);
    throw error;
  }
};

describe("PublishBody", () => {
  it("fills defaults: no category, no topic, every option on, no tags, not a notice", () => {
    const body = parseInput(PublishBody, base);
    expect(body).toEqual({
      title: "제목",
      doc: base.doc,
      categoryId: null,
      topic: null,
      visibility: "public",
      options: { comment: true, like: true, search: true, share: true, external: true },
      tags: [],
      isNotice: false,
      coverPhotoId: null,
    });
    expect("publishAt" in body).toBe(false);
  });

  it("keeps public and private, refuses the neighbour ones with their own message", () => {
    expect(parseInput(PublishBody, { ...base, visibility: "private" }).visibility).toBe("private");
    expect(messagesOf(PublishBody, { ...base, visibility: "neighbor" })).toEqual(["이웃 공개는 아직 지원하지 않습니다."]);
    expect(messagesOf(PublishBody, { ...base, visibility: "mutual" })).toEqual(["이웃 공개는 아직 지원하지 않습니다."]);
    expect(messagesOf(PublishBody, { ...base, visibility: "all" })).toEqual(["공개 범위는 public 또는 private로 보내 주세요."]);
    expect(messagesOf(PublishBody, { title: "제목", doc: base.doc }).length).toBe(1);
  });

  it("accepts publishAt only as null or missing (scheduled publishing is not supported yet)", () => {
    expect(messagesOf(PublishBody, { ...base, publishAt: null })).toEqual([]);
    expect(messagesOf(PublishBody, { ...base, publishAt: "2026-12-08T09:00:00.000Z" })).toEqual(["예약 발행은 아직 지원하지 않습니다."]);
  });

  it("cleans tags and topic: # and spaces dropped, empty topic is none", () => {
    const body = parseInput(PublishBody, { ...base, tags: ["#여행", " 여행 ", "맛집"], topic: "  " });
    expect(body.tags).toEqual(["여행", "맛집"]);
    expect(body.topic).toBeNull();
    expect(messagesOf(PublishBody, { ...base, topic: "가".repeat(31) })).toEqual(["주제는 30자까지 쓸 수 있어요."]);
  });

  it("checks the category id shape only (whether it is mine is checked against the database)", () => {
    expect(parseInput(PublishBody, { ...base, categoryId: "cat_1" }).categoryId).toBe("cat_1");
    expect(messagesOf(PublishBody, { ...base, categoryId: "../x" })).toEqual(["카테고리 id가 올바르지 않습니다."]);
  });

  it("takes the first photo as the cover when none is chosen, and refuses a cover that is not in the body", () => {
    const withPhotos = { ...base, doc: doc(text("앞"), photo("a1"), photo("b2")) };
    expect(parseInput(PublishBody, withPhotos).coverPhotoId).toBe("a1");
    expect(parseInput(PublishBody, { ...withPhotos, coverPhotoId: "b2" }).coverPhotoId).toBe("b2");
    expect(messagesOf(PublishBody, { ...withPhotos, coverPhotoId: "zz" })).toEqual(["대표 사진은 본문에 넣은 사진 중에서 골라 주세요."]);
    expect(parseInput(PublishBody, base).coverPhotoId).toBeNull();
  });

  it("refuses unknown fields and half-filled options", () => {
    expect(messagesOf(PublishBody, { ...base, slug: "my-post" }).length).toBe(1);
    expect(messagesOf(PublishBody, { ...base, options: { comment: false } }).length).toBeGreaterThan(0);
  });

  it("accepts keepDefault without storing anything for it yet", () => {
    expect(parseInput(PublishBody, { ...base, keepDefault: true }).keepDefault).toBe(true);
  });
});

describe("PostEditBody", () => {
  it("is the publish body without publishAt", () => {
    expect(messagesOf(PostEditBody, base)).toEqual([]);
    expect(messagesOf(PostEditBody, { ...base, publishAt: null }).length).toBe(1);
  });
});

describe("DeletePostsBody", () => {
  it("takes 1–100 ids and counts the same id once", () => {
    expect(parseInput(DeletePostsBody, { ids: ["a", "b", "a"] }).ids).toEqual(["a", "b"]);
    expect(messagesOf(DeletePostsBody, { ids: [] })).toEqual(["지울 글을 하나 이상 골라 주세요."]);
    const many = Array.from({ length: DELETE_IDS_MAX + 1 }, (_, i) => `p${i}`);
    expect(messagesOf(DeletePostsBody, { ids: many })).toEqual([`글은 한 번에 ${DELETE_IDS_MAX}개까지 지울 수 있어요.`]);
    expect(messagesOf(DeletePostsBody, { ids: ["a b"] })).toEqual(["글 id가 올바르지 않습니다."]);
  });
});

describe("photoIds", () => {
  it("finds photos in nested blocks in body order and skips files", () => {
    const nested = doc(photo("x"), { type: "blockquote", content: [photo("y")] }, { type: "file", attrs: { src: "file:f" } });
    expect(photoIds(nested)).toEqual(["x", "y"]);
  });
});

describe("parsePostId", () => {
  it("answers a malformed id with the given 404", () => {
    expect(() => parsePostId("../etc", postNotFound)).toThrow("글을 찾을 수 없습니다.");
    expect(parsePostId("abc-1_2", postNotFound)).toBe("abc-1_2");
  });
});

describe("canRead (8-1 공개/비공개 규칙)", () => {
  const pub = { author_id: "me", visibility: "public" as const };
  const priv = { author_id: "me", visibility: "private" as const };

  it("anyone reads a public post, signed in or not", () => {
    expect(canRead(pub, "other", false)).toBe(true);
    expect(canRead(pub, null, false)).toBe(true);
  });

  it("비공개 글은 주소로 열어도 작성자만 읽을 수 있다", () => {
    expect(canRead(priv, "me", false)).toBe(true);
    expect(canRead(priv, "other", false)).toBe(false);
    expect(canRead(priv, null, false)).toBe(false);
  });

  it("?for=edit is the author's only, even for a public post", () => {
    expect(canRead(pub, "me", true)).toBe(true);
    expect(canRead(pub, "other", true)).toBe(false);
    expect(canRead({ author_id: "me", visibility: "neighbor" }, "other", false)).toBe(false);
  });
});

describe("toPost", () => {
  it("turns a row into the answer shape", () => {
    const row: PostRow = {
      id: "p1",
      author_id: "u1",
      title: "제목",
      content: JSON.stringify(base.doc),
      category_id: null,
      topic: "여행",
      visibility: "private",
      allow_comment: 1,
      allow_like: 0,
      allow_search: 1,
      allow_share: 0,
      allow_external: 1,
      is_notice: 1,
      cover_photo_id: null,
      published_at: "2026-12-07T01:02:03.456Z",
      updated_at: "2026-12-07T01:02:03.456Z",
    };
    expect(toPost(row, ["여행"])).toEqual({
      id: "p1",
      authorId: "u1",
      title: "제목",
      doc: base.doc,
      categoryId: null,
      topic: "여행",
      visibility: "private",
      options: { comment: true, like: false, search: true, share: false, external: true },
      tags: ["여행"],
      isNotice: true,
      coverPhotoId: null,
      publishedAt: "2026-12-07T01:02:03.456Z",
      updatedAt: "2026-12-07T01:02:03.456Z",
    });
    expect(postUrl("p1")).toBe("/blog/p/p1");
  });
});
