// 글 발행·고치기·지우기 입력 검사와 글 응답 모양 (button_action.md 1-3, 8-1, 8-4, #75).
import { describe, expect, it } from "vitest";
import type { TipTapDoc } from "@api/posts";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { encodeCursor } from "../src/http/cursor";
import {
  BULK_IDS_MAX,
  BulkPostsBody,
  EXCERPT_LENGTH,
  POST_PAGE_SIZE,
  SEARCH_MAX,
  parseBlogPostsQuery,
  parseManagePostsQuery,
  parsePostSort,
  toBlogPostPage,
  toManageItem,
  type PostListRow,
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
  toPublishDefaults,
  visibilityOfDefaultState,
  DraftCreateBody,
  TEMPLATES_MAX,
  pageRefusal,
  parseManageListQuery,
  templatesFull,
  toTemplateItem,
  REVISIONS_MAX,
  parseRevisionNumber,
  toRevision,
  toRevisionItem,
  scheduleAt,
  SCHEDULE_MAX_MS,
  PASSWORD_MAX,
  fitsBcrypt,
  UnlockBody,
  storedVisibility,
  toProtectedPreview,
  wrongPassword,
  postLocked,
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
      publishAt: null,
    });
  });

  it("공개·이웃·서로이웃·비공개를 받고, 보호와 모르는 값은 400(#245)", () => {
    for (const visibility of ["public", "neighbor", "mutual", "private"]) {
      expect(parseInput(PublishBody, { ...base, visibility }).visibility).toBe(visibility);
    }
    expect(messagesOf(PublishBody, { ...base, visibility: "all" })).toEqual(["공개 범위는 public·neighbor·mutual·private·protected 중 하나로 보내 주세요."]);
    expect(messagesOf(PublishBody, { ...base, visibility: "Public" })).toEqual(["공개 범위는 public·neighbor·mutual·private·protected 중 하나로 보내 주세요."]);
    expect(messagesOf(PublishBody, { title: "제목", doc: base.doc }).length).toBe(1);
  });

  it("publishAt: ISO 시각·null·생략은 받고, 형식이 아니면 400(#318)", () => {
    expect(parseInput(PublishBody, { ...base, publishAt: null }).publishAt).toBeNull();
    expect(parseInput(PublishBody, { ...base, publishAt: "2026-12-20T09:00:00.000Z" }).publishAt).toBe("2026-12-20T09:00:00.000Z");
    expect(parseInput(PublishBody, { ...base, publishAt: "2026-12-20T18:00:00+09:00" }).publishAt).toBe("2026-12-20T18:00:00+09:00");
    for (const bad of ["내일", "2026-12-20", 1765000000000]) {
      expect(messagesOf(PublishBody, { ...base, publishAt: bad })).toEqual(["예약 시각을 날짜와 시각(ISO 8601)으로 보내 주세요."]);
    }
  });

  it("scheduleAt: 5분 뒤 ~ 1년 안만, UTC 밀리초로 저장(#318)", () => {
    const now = Date.parse("2026-12-10T00:00:00.000Z");
    const out = "예약 시각은 5분 뒤부터 1년 안으로 정해 주세요.";
    expect(scheduleAt("2026-12-10T00:05:00.000Z", now)).toBe("2026-12-10T00:05:00.000Z");
    expect(scheduleAt("2026-12-10T18:00:00+09:00", now)).toBe("2026-12-10T09:00:00.000Z");
    expect(scheduleAt(new Date(now + SCHEDULE_MAX_MS).toISOString(), now)).toBe("2027-12-10T00:00:00.000Z");
    expect(errorOf(() => scheduleAt("2026-12-10T00:04:59.999Z", now))).toBe(out);
    expect(errorOf(() => scheduleAt("2026-12-09T00:00:00.000Z", now))).toBe(out);
    expect(errorOf(() => scheduleAt(new Date(now + SCHEDULE_MAX_MS + 1).toISOString(), now))).toBe(out);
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
    expect(canRead({ author_id: "me", visibility: "neighbor", viewer_follows: 1 }, "other", true)).toBe(false);
  });

  it("이웃 글은 나를 이웃으로 추가한 사람이 아니라, 내가 이웃으로 추가한 작성자의 글(#245)", () => {
    const nb = { author_id: "me", visibility: "neighbor" as const };
    expect(canRead({ ...nb, viewer_follows: 1 }, "other", false)).toBe(true);
    expect(canRead({ ...nb, author_follows: 1 }, "other", false)).toBe(false);
    expect(canRead({ ...nb, viewer_follows: 0 }, "other", false)).toBe(false);
    expect(canRead({ ...nb, viewer_follows: 1 }, null, false)).toBe(false);
    expect(canRead(nb, "me", false)).toBe(true);
  });

  it("서로이웃 글은 둘 다 추가했을 때만, 이웃 칸을 안 읽은 호출은 못 봄(#245)", () => {
    const mu = { author_id: "me", visibility: "mutual" as const };
    expect(canRead({ ...mu, viewer_follows: 1, author_follows: 1 }, "other", false)).toBe(true);
    expect(canRead({ ...mu, viewer_follows: 1, author_follows: 0 }, "other", false)).toBe(false);
    expect(canRead({ ...mu, viewer_follows: 0, author_follows: 1 }, "other", false)).toBe(false);
    expect(canRead(mu, "other", false)).toBe(false);
    expect(canRead({ author_id: "me", visibility: "neighbor" }, "other", false)).toBe(false);
    expect(canRead({ author_id: "me", visibility: "private", viewer_follows: 1, author_follows: 1 }, "other", false)).toBe(false);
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
      admin_locked: 1,
      is_protected: 0,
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
      slug: null,
    });
    expect(postUrl("p1")).toBe("/blog/p/p1");
  });

  it("관리자 잠금은 ?for=edit(작성자 편집)에만 담는다(#190)", () => {
    const row = { id: "p1", author_id: "u1", title: "t", content: JSON.stringify(base.doc), category_id: null, topic: null,
      visibility: "private" as const, allow_comment: 1, allow_like: 1, allow_search: 1, allow_share: 1, allow_external: 1,
      is_notice: 0, cover_photo_id: null, published_at: "x", updated_at: "x", admin_locked: 1, is_protected: 0 };
    expect(toPost(row, [], true).adminLocked).toBe(true);
    expect(toPost({ ...row, admin_locked: 0 }, [], true).adminLocked).toBe(false);
    expect(toPost(row, [])).not.toHaveProperty("adminLocked");
  });

  it("잠긴 글을 공개로 바꾸면 403 FORBIDDEN(#190)", () => {
    const error = postLocked();
    expect([error.status, error.code, error.message]).toEqual([403, "FORBIDDEN", "관리자가 비공개로 바꾼 글이라 공개할 수 없어요."]);
  });
});

// ---- #76 글 목록·글 관리·일괄 변경 ----

/** The 400 message, or "" when it passes. */
const errorOf = (fn: () => unknown): string => {
  try {
    fn();
    return "";
  } catch (error) {
    if (error instanceof ApiError) return error.message;
    throw error;
  }
};

describe("parsePostSort (과제 명세 정렬)", () => {
  it("latest가 기본, oldest도 받고 나머지는 400", () => {
    expect(parsePostSort(undefined)).toBe("latest");
    expect(parsePostSort("oldest")).toBe("oldest");
    expect(errorOf(() => parsePostSort("views"))).toBe("정렬(sort)은 latest 또는 oldest로 보내 주세요.");
    expect(errorOf(() => parsePostSort(["latest", "oldest"]))).toBe("정렬(sort)는 한 번만 보내 주세요.");
  });
});

describe("parseBlogPostsQuery (8-5)", () => {
  it("아무것도 없으면 전체·최신순·첫 페이지", () => {
    expect(parseBlogPostsQuery({})).toEqual({ category: undefined, tag: undefined, sort: "latest", cursor: null });
  });

  it("태그는 저장할 때와 같이 #·공백을 지우고, 카테고리는 id 모양만 본다", () => {
    expect(parseBlogPostsQuery({ tag: " #여행 ", category: "cat_1" })).toMatchObject({ tag: "여행", category: "cat_1" });
    expect(errorOf(() => parseBlogPostsQuery({ tag: "여 행" }))).toBe("태그에는 띄어쓰기·쉼표·#를 쓸 수 없어요.");
    expect(errorOf(() => parseBlogPostsQuery({ category: "../x" }))).toBe("카테고리 id가 올바르지 않습니다.");
  });

  it("cursor는 서버가 만든 것만 받는다", () => {
    const cursor = encodeCursor({ at: "2026-12-07T01:02:03.456Z", id: "p1" });
    expect(parseBlogPostsQuery({ cursor }).cursor).toEqual({ at: "2026-12-07T01:02:03.456Z", id: "p1" });
    expect(errorOf(() => parseBlogPostsQuery({ cursor: "!!" }))).toBe("다음 페이지 위치(cursor)가 올바르지 않습니다.");
  });
});

describe("parseManagePostsQuery (8-13 글 관리)", () => {
  it("기본값: 전체·1쪽·최신순·제목 검색 없음", () => {
    expect(parseManagePostsQuery({})).toEqual({ state: "all", category: undefined, page: 1, sort: "latest", field: "title", q: undefined });
  });

  it("상태·카테고리 없음·쪽·검색", () => {
    expect(parseManagePostsQuery({ state: "private", category: "none", page: "3", sort: "oldest", field: "content", q: "  봄  " })).toEqual({
      state: "private",
      category: "none",
      page: 3,
      sort: "oldest",
      field: "content",
      q: "봄",
    });
    expect(parseManagePostsQuery({ field: "tag", q: "#여행" }).q).toBe("여행");
    expect(parseManagePostsQuery({ q: "   " }).q).toBeUndefined();
  });

  it("보호·모르는 값·0쪽·긴 검색어는 400", () => {
    expect(parseManagePostsQuery({ state: "protected" }).state).toBe("protected");
    expect(errorOf(() => parseManagePostsQuery({ state: "draft" }))).toBe("상태(state)는 all·public·neighbor·mutual·private·protected·scheduled로 보내 주세요.");
    expect(parseManagePostsQuery({ state: "scheduled" }).state).toBe("scheduled");
    expect(parseManagePostsQuery({ state: "neighbor" }).state).toBe("neighbor");
    expect(parseManagePostsQuery({ state: "mutual" }).state).toBe("mutual");
    for (const page of ["0", "-1", "1.5", "abc", "1234567"]) {
      expect(errorOf(() => parseManagePostsQuery({ page }))).toBe("페이지(page)는 1 이상의 숫자로 보내 주세요.");
    }
    expect(errorOf(() => parseManagePostsQuery({ field: "author" }))).toBe("검색 칸(field)은 title·content·tag로 보내 주세요.");
    expect(errorOf(() => parseManagePostsQuery({ q: "가".repeat(SEARCH_MAX + 1) }))).toBe(`검색어는 ${SEARCH_MAX}자까지 쓸 수 있어요.`);
  });
});

describe("BulkPostsBody (8-13 [변경])", () => {
  it("공개 범위나 카테고리 중 하나 이상, 같은 id는 한 번", () => {
    expect(parseInput(BulkPostsBody, { ids: ["a", "a", "b"], visibility: "private" })).toEqual({ ids: ["a", "b"], visibility: "private" });
    expect(parseInput(BulkPostsBody, { ids: ["a"], categoryId: null })).toEqual({ ids: ["a"], categoryId: null });
    expect(messagesOf(BulkPostsBody, { ids: ["a"] })).toEqual(["바꿀 공개 범위나 카테고리를 보내 주세요."]);
  });

  it("보호는 400, 이웃·서로이웃은 됨(#245), 1~100개", () => {
    expect(messagesOf(BulkPostsBody, { ids: ["a"], visibility: "protected" })).toEqual(["보호 글은 일괄 변경으로 바꿀 수 없어요. 글마다 비밀번호를 정해 주세요."]);
    expect(parseInput(BulkPostsBody, { ids: ["a"], visibility: "neighbor" }).visibility).toBe("neighbor");
    expect(parseInput(BulkPostsBody, { ids: ["a"], visibility: "mutual" }).visibility).toBe("mutual");
    expect(messagesOf(BulkPostsBody, { ids: [], visibility: "public" })).toEqual(["바꿀 글을 하나 이상 골라 주세요."]);
    const many = Array.from({ length: BULK_IDS_MAX + 1 }, (_, i) => `p${i}`);
    expect(messagesOf(BulkPostsBody, { ids: many, visibility: "public" })).toEqual([`글은 한 번에 ${BULK_IDS_MAX}개까지 바꿀 수 있어요.`]);
    expect(messagesOf(BulkPostsBody, { ids: ["a"], visibility: "public", title: "x" }).length).toBe(1);
  });
});

describe("toBlogPostPage·toManageItem", () => {
  const row = (i: number): PostListRow => ({
    id: `p${i}`,
    title: `글 ${i}`,
    excerpt: "가".repeat(EXCERPT_LENGTH),
    category_id: null,
    cover_photo_id: i === 0 ? "c1" : null,
    is_notice: i === 0 ? 1 : 0,
    visibility: "public",
    published_at: `2026-12-07T00:00:${String(59 - i).padStart(2, "0")}.000Z`,
    admin_locked: i === 1 ? 1 : 0,
    author_id: "me",
    is_protected: 0,
    slug: i === 0 ? "글-0-p0" : null,
  });

  it("한 쪽 + 1줄을 받으면 다음 cursor는 그 쪽 마지막 글", () => {
    const rows = Array.from({ length: POST_PAGE_SIZE + 1 }, (_, i) => row(i));
    const { items, nextCursor } = toBlogPostPage(rows, null);
    expect(items).toHaveLength(POST_PAGE_SIZE);
    expect(items[0]).toMatchObject({ id: "p0", coverPhotoId: "c1", isNotice: true, slug: "글-0-p0" });
    expect(items[0]?.excerpt).toHaveLength(EXCERPT_LENGTH);
    const last = rows[POST_PAGE_SIZE - 1] as PostListRow;
    expect(nextCursor).toBe(encodeCursor({ at: last.published_at, id: last.id }));
  });

  it("마지막 쪽이면 nextCursor null", () => {
    expect(toBlogPostPage([row(0), row(1)], null).nextCursor).toBeNull();
    expect(toBlogPostPage([], null).items).toEqual([]);
  });

  it("관리 목록 줄 모양", () => {
    expect(toManageItem(row(1))).toEqual({
      id: "p1", title: "글 1", categoryId: null, visibility: "public", publishedAt: "2026-12-07T00:00:58.000Z", publishAt: null, adminLocked: true, slug: null,
    });
    expect(toManageItem({ ...row(2), published_at: null as unknown as string, publish_at: "2026-12-20T00:00:00.000Z" })).toMatchObject({ publishedAt: null, publishAt: "2026-12-20T00:00:00.000Z" });
    expect(toManageItem(row(2)).adminLocked).toBe(false);
  });

  it("블로그 목록 줄에는 관리자 잠금을 넣지 않음(#190)", () => {
    expect(toBlogPostPage([row(1)], null).items[0]).not.toHaveProperty("adminLocked");
  });
});

// ---- #254 보호 글 ----

describe("보호 글 비밀번호 입력(#254)", () => {
  const prot = { ...base, visibility: "protected" };
  it("발행: 보호 + 4~30자 비밀번호는 통과, 공백도 글자로 셈", () => {
    expect(parseInput(PublishBody, { ...prot, password: "abcd" }).password).toBe("abcd");
    expect(parseInput(PublishBody, { ...prot, password: " 비 번 " }).password).toBe(" 비 번 ");
    expect(parseInput(PublishBody, { ...prot, password: "😀😀😀😀" }).password).toBe("😀😀😀😀");
  });
  it("발행: 보호인데 비밀번호 없음·3자·31자·제어 문자·글자 아님은 400", () => {
    expect(messagesOf(PublishBody, prot)).toEqual(["보호 글 비밀번호를 입력해 주세요."]);
    expect(messagesOf(PublishBody, { ...prot, password: "abc" })).toEqual(["보호 글 비밀번호는 4~30자로 정해 주세요."]);
    expect(messagesOf(PublishBody, { ...prot, password: "a".repeat(PASSWORD_MAX + 1) })).toEqual(["보호 글 비밀번호는 4~30자로 정해 주세요."]);
    expect(messagesOf(PublishBody, { ...prot, password: "ab\tcd" })).toEqual(["비밀번호에 쓸 수 없는 글자가 있어요."]);
    expect(messagesOf(PublishBody, { ...prot, password: 1234 })).toEqual(["보호 글 비밀번호를 글자로 보내 주세요."]);
  });
  it("bcrypt 72바이트: 한글 24자 통과·25자 400, 영문 30자 통과·31자 400(세웅님 #254)", () => {
    const TOO_LONG = "보호 글 비밀번호가 너무 길어요(한글 24자까지).";
    expect(parseInput(PublishBody, { ...prot, password: "가".repeat(24) }).password).toHaveLength(24);
    expect(messagesOf(PublishBody, { ...prot, password: "가".repeat(25) })).toEqual([TOO_LONG]);
    expect(parseInput(PublishBody, { ...prot, password: "a".repeat(30) }).password).toHaveLength(30);
    expect(messagesOf(PublishBody, { ...prot, password: "a".repeat(31) })).toEqual(["보호 글 비밀번호는 4~30자로 정해 주세요."]);
  });

  it("잠금 풀기용 72바이트 확인: 한글 24자 true, 24자 + 한 글자 false(세웅님 #255 리뷰)", () => {
    expect(fitsBcrypt("가".repeat(24))).toBe(true);
    expect(fitsBcrypt("가".repeat(24) + "a")).toBe(false);
    expect(fitsBcrypt("a".repeat(72))).toBe(true);
    expect(fitsBcrypt("a".repeat(73))).toBe(false);
  });

  it("고치기: 보호인데 비밀번호를 안 보내면 통과(기존 비밀번호 유지는 서버가 확인)", () => {
    expect(parseInput(PostEditBody, prot).password).toBeUndefined();
  });
  it("보호가 아닌데 비밀번호를 보내면 400(발행·고치기)", () => {
    expect(messagesOf(PublishBody, { ...base, password: "abcd" })).toEqual(["보호 글이 아니면 비밀번호를 보내지 않아요."]);
    expect(messagesOf(PostEditBody, { ...base, visibility: "private", password: "abcd" })).toEqual(["보호 글이 아니면 비밀번호를 보내지 않아요."]);
  });
  it("DB에는 보호를 비공개로 저장", () => {
    expect(storedVisibility("protected")).toBe("private");
    for (const v of ["public", "neighbor", "mutual", "private"] as const) expect(storedVisibility(v)).toBe(v);
  });
  it("잠금 풀기 입력: 빈 값·글자 아님 400, 4자 규칙은 안 봄", () => {
    expect(parseInput(UnlockBody, { password: "a" }).password).toBe("a");
    expect(messagesOf(UnlockBody, { password: "" })).toEqual(["비밀번호를 입력해 주세요."]);
    expect(messagesOf(UnlockBody, {})).toEqual(["비밀번호를 글자로 보내 주세요."]);
    expect(messagesOf(UnlockBody, { password: "abcd", extra: 1 }).length).toBe(1);
    const e = wrongPassword();
    expect([e.status, e.code, e.message]).toEqual([403, "FORBIDDEN", "비밀번호가 틀렸어요."]);
  });
});

describe("보호 글 응답 모양(#254)", () => {
  const listRow = (over: Partial<PostListRow> = {}): PostListRow => ({
    id: "p1", title: "보호", excerpt: "비밀 내용", category_id: null, cover_photo_id: "c1", is_notice: 0, visibility: "private",
    published_at: "2026-12-09T00:00:00.000Z", admin_locked: 0, author_id: "me", is_protected: 1, slug: null, ...over,
  });
  it("남이 보는 블로그 목록: 제목만(요약·대표 사진 없음), 공개 범위 protected", () => {
    expect(toBlogPostPage([listRow()], "other").items[0]).toMatchObject({ title: "보호", excerpt: "", coverPhotoId: null, visibility: "protected" });
    expect(toBlogPostPage([listRow()], null).items[0]?.excerpt).toBe("");
  });
  it("작성자 본인 목록은 요약·대표 사진 그대로", () => {
    expect(toBlogPostPage([listRow()], "me").items[0]).toMatchObject({ excerpt: "비밀 내용", coverPhotoId: "c1", visibility: "protected" });
    expect(toBlogPostPage([listRow({ is_protected: 0 })], "other").items[0]).toMatchObject({ excerpt: "비밀 내용", visibility: "private" });
  });
  it("글 관리 줄: 보호면 protected", () => {
    expect(toManageItem(listRow()).visibility).toBe("protected");
    expect(toManageItem(listRow({ is_protected: 0 })).visibility).toBe("private");
  });
  it("남이 연 보호 글: 본문 없이 제목·protected만", () => {
    const preview = toProtectedPreview({ id: "p1", author_id: "me", title: "보호", published_at: "x" });
    expect(preview).toEqual({ id: "p1", authorId: "me", title: "보호", visibility: "protected", protected: true, publishedAt: "x" });
    expect(preview).not.toHaveProperty("doc");
  });
});

// ---- #317 글 종류·공지·페이지·서식 관리 ----

describe("글 종류(kind) 입력(#317)", () => {
  const draft = { title: "t", doc: base.doc };
  it("처음 임시저장: 없으면 post, post·page·template 받음", () => {
    expect(parseInput(DraftCreateBody, draft).kind).toBe("post");
    for (const kind of ["post", "page", "template"]) expect(parseInput(DraftCreateBody, { ...draft, kind }).kind).toBe(kind);
  });
  it("모르는 종류·글자 아님은 400", () => {
    expect(messagesOf(DraftCreateBody, { ...draft, kind: "notice" })).toEqual(["글 종류(kind)는 post·page·template 중 하나로 보내 주세요."]);
    expect(messagesOf(DraftCreateBody, { ...draft, kind: 1 })).toEqual(["글 종류(kind)는 post·page·template 중 하나로 보내 주세요."]);
    expect(messagesOf(DraftCreateBody, { ...draft, extra: 1 }).length).toBe(1);
  });
  it("발행·고치기에는 kind를 보낼 수 없음(종류는 안 바뀜)", () => {
    expect(messagesOf(PublishBody, { ...base, kind: "page" }).length).toBe(1);
    expect(messagesOf(PostEditBody, { ...base, kind: "post" }).length).toBe(1);
  });
  it("페이지에는 카테고리·태그·공지를 넣지 않음", () => {
    const plain = { categoryId: null, tags: [], isNotice: false };
    expect(pageRefusal(plain)).toBe(false);
    expect(pageRefusal({ ...plain, categoryId: "c1" })).toBe(true);
    expect(pageRefusal({ ...plain, tags: ["a"] })).toBe(true);
    expect(pageRefusal({ ...plain, isNotice: true })).toBe(true);
  });
  it("서식 한도 문구", () => {
    expect(templatesFull().message).toBe(`서식은 ${TEMPLATES_MAX}개까지 저장할 수 있어요.`);
    expect(TEMPLATES_MAX).toBe(50);
  });
});

describe("공지·페이지·서식 관리 목록 입력(#317)", () => {
  it("기본 1쪽, 검색어 앞뒤 공백 지움, 빈 검색어는 없음", () => {
    expect(parseManageListQuery({})).toEqual({ page: 1, q: undefined });
    expect(parseManageListQuery({ page: "2", q: "  봄  " })).toEqual({ page: 2, q: "봄" });
    expect(parseManageListQuery({ q: "   " }).q).toBeUndefined();
  });
  it("0쪽·문자·101자·같은 칸 두 번은 400", () => {
    for (const page of ["0", "abc", "1.5"]) expect(errorOf(() => parseManageListQuery({ page }))).toBe("페이지(page)는 1 이상의 숫자로 보내 주세요.");
    expect(errorOf(() => parseManageListQuery({ q: "가".repeat(101) }))).toBe("검색어는 100자까지 쓸 수 있어요.");
    expect(parseManageListQuery({ q: "가".repeat(100) }).q).toHaveLength(100);
    expect(errorOf(() => parseManageListQuery({ page: ["1", "2"] }))).not.toBe("");
  });
  it("서식 줄 모양", () => {
    expect(toTemplateItem({ id: "t1", title: "서식", updated_at: "x" })).toEqual({ id: "t1", title: "서식", savedAt: "x" });
  });
});

// ---- #332 수정 이력 ----

describe("수정 이력(#332)", () => {
  it("판 번호: 1 이상의 정수만, 아니면 404 \"수정 이력을 찾을 수 없어요.\"", () => {
    expect(parseRevisionNumber("1")).toBe(1);
    expect(parseRevisionNumber("37")).toBe(37);
    for (const bad of ["0", "-1", "1.5", "abc", "", "01", "1234567890"]) {
      try { parseRevisionNumber(bad); throw new Error("no throw"); } catch (e) { expect((e as ApiError).status).toBe(404); }
      expect(errorOf(() => parseRevisionNumber(bad))).toBe("수정 이력을 찾을 수 없어요.");
    }
  });
  it("목록 줄은 본문 없이, 한 판은 본문(JSON)까지", () => {
    const row = { revision: 3, title: "옛 제목", created_at: "2026-12-10T00:00:00.000Z", doc: JSON.stringify(base.doc) };
    expect(toRevisionItem(row)).toEqual({ revision: 3, title: "옛 제목", createdAt: "2026-12-10T00:00:00.000Z" });
    expect(toRevision(row)).toEqual({ revision: 3, title: "옛 제목", createdAt: "2026-12-10T00:00:00.000Z", doc: base.doc });
  });
  it("글마다 50판", () => {
    expect(REVISIONS_MAX).toBe(50);
  });
});

// ---- #341 발행 기본값 ----

describe("발행 기본값(#341)", () => {
  const ALL = { comment: true, like: true, search: true, share: true, external: true };
  it("콘텐츠 설정 기본 글 상태 → 공개 범위", () => {
    expect(visibilityOfDefaultState("공개")).toBe("public");
    expect(visibilityOfDefaultState("비공개")).toBe("private");
    expect(visibilityOfDefaultState("보호")).toBe("protected");
  });
  it("저장한 적 없음: 기본 글 상태 + 카테고리·주제 없음·옵션 전부 켬", () => {
    expect(toPublishDefaults(null, "비공개")).toEqual({ categoryId: null, visibility: "private", options: ALL, topic: null });
    expect(toPublishDefaults(null, "공개").visibility).toBe("public");
  });
  it("저장한 값: 옵션 JSON·주제, 지워진 카테고리는 null", () => {
    const row = { category_id: "c1", category_ok: 1, topic: "여행", visibility: "neighbor" as const, options: JSON.stringify({ ...ALL, like: false }) };
    expect(toPublishDefaults(row, "공개")).toEqual({ categoryId: "c1", visibility: "neighbor", options: { ...ALL, like: false }, topic: "여행" });
    expect(toPublishDefaults({ ...row, category_ok: 0 }, "공개").categoryId).toBeNull();
  });
});
