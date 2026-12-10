// 댓글 입력 검사·답글 깊이·지우기 권한·목록 모양 (명세 (2)-필수2, button_action.md 8-3, #140).
import { describe, expect, it } from "vitest";
import { decodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  COMMENT_PAGE_SIZE,
  COMMENT_TEXT_MAX,
  CreateCommentBody,
  EditCommentBody,
  canDeleteComment,
  canWriteComment,
  canEditComment,
  commentNotifyTargets,
  parseCommentId,
  replyNotifyWriter,
  replyRoot,
  toComment,
  toCommentPage,
  toMyComments,
  MY_COMMENTS_PAGE_SIZE,
  type MyCommentRow,
  type CommentRow,
  type Viewer,
} from "../src/routes/comments-schema";

const failedPaths = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return (error.extra?.fields as { path: string }[]).map((f) => f.path);
    throw error;
  }
  return [];
};
const create = (body: unknown) => parseInput(CreateCommentBody, body);

const OWNER = "owner";
const nobody: Viewer = { id: null, isAdmin: false };
const as = (id: string, isAdmin = false): Viewer => ({ id, isAdmin });

let seq = 0;
/** A comments row; times go up with each call so the order of creation is the order of time. */
const row = (fields: Partial<CommentRow> = {}): CommentRow => {
  seq += 1;
  const at = `2026-12-08T00:00:${String(seq % 60).padStart(2, "0")}.${String(seq).padStart(3, "0")}Z`;
  return {
    id: `c${seq}`,
    post_id: "p1",
    user_id: "writer",
    parent_id: null,
    text: `댓글 ${seq}`,
    created_at: at,
    updated_at: at,
    deleted_at: null,
    nickname: "글쓴이",
    like_count: 0,
    liked: 0,
    ...fields,
  };
};

describe("댓글 입력", () => {
  it("앞뒤 공백을 지우고 저장한다", () => {
    expect(create({ text: "  안녕하세요  " })).toEqual({ text: "안녕하세요" });
    expect(parseInput(EditCommentBody, { text: "\n고친 글\t" })).toEqual({ text: "고친 글" });
  });

  it("빈 칸·공백만은 400", () => {
    for (const text of ["", "   ", "\n\t"]) expect(failedPaths(() => create({ text }))).toEqual(["text"]);
  });

  it(`${COMMENT_TEXT_MAX}자까지 통과, 하나 더면 400`, () => {
    expect(create({ text: "가".repeat(COMMENT_TEXT_MAX) }).text).toHaveLength(COMMENT_TEXT_MAX);
    expect(failedPaths(() => create({ text: "가".repeat(COMMENT_TEXT_MAX + 1) }))).toEqual(["text"]);
  });

  it("이모지는 SQLite length()처럼 1자로 센다(3000개 통과)", () => {
    expect([...create({ text: "😀".repeat(COMMENT_TEXT_MAX) }).text]).toHaveLength(COMMENT_TEXT_MAX);
    expect(failedPaths(() => create({ text: "😀".repeat(COMMENT_TEXT_MAX + 1) }))).toEqual(["text"]);
  });

  it("글자가 아니거나 모르는 칸은 400", () => {
    expect(failedPaths(() => create({ text: 3 }))).toEqual(["text"]);
    expect(failedPaths(() => create({}))).toEqual(["text"]);
    expect(failedPaths(() => create({ text: "a", postId: "p2" }))).toEqual([""]);
    expect(failedPaths(() => parseInput(EditCommentBody, { text: "a", parentId: "c1" }))).toEqual([""]);
  });

  it("parentId는 없음·null·id 모양만, 다른 것은 400", () => {
    expect(create({ text: "a", parentId: "c-1_A" }).parentId).toBe("c-1_A");
    expect(create({ text: "a", parentId: null }).parentId).toBeNull();
    expect(create({ text: "a" }).parentId).toBeUndefined();
    for (const parentId of ["", "a b", "../x", "x".repeat(65), 7]) expect(failedPaths(() => create({ text: "a", parentId }))).toEqual(["parentId"]);
  });

  it("주소의 댓글 id가 id 모양이 아니면 없는 댓글과 같은 404", () => {
    expect(parseCommentId("c-1_A")).toBe("c-1_A");
    for (const bad of ["", "a b", "x".repeat(65)]) {
      expect(() => parseCommentId(bad)).toThrow(expect.objectContaining({ status: 404, message: "댓글을 찾을 수 없어요." }));
    }
  });
});

describe("답글 깊이 1단계", () => {
  it("첫 댓글에 답글 → 그 댓글 밑", () => {
    expect(replyRoot({ id: "top", parent_id: null })).toBe("top");
  });

  it("답글에 답글 → 그 답글이 달린 첫 댓글 밑", () => {
    expect(replyRoot({ id: "reply", parent_id: "top" })).toBe("top");
  });
});

describe("댓글 알림 받는 사람", () => {
  it("댓글: 글 주인만, 내 글에 내가 쓰면 없음", () => {
    expect(commentNotifyTargets("b", "owner", null)).toEqual(["owner"]);
    expect(commentNotifyTargets("owner", "owner", null)).toEqual([]);
  });

  it("답글: 글 주인과 답한 댓글의 작성자, 나와 겹침은 빼고 한 번씩", () => {
    expect(commentNotifyTargets("c", "owner", "b")).toEqual(["owner", "b"]);
    expect(commentNotifyTargets("b", "owner", "b")).toEqual(["owner"]);
    expect(commentNotifyTargets("owner", "owner", "b")).toEqual(["b"]);
    expect(commentNotifyTargets("c", "owner", "owner")).toEqual(["owner"]);
  });
});

describe("답글 알림: 답한 댓글의 작성자가 글을 읽을 수 있을 때만 (#322)", () => {
  const parent = (user_id: string, viewer_follows = 0, author_follows = 0) => ({ id: "c1", parent_id: null, user_id, viewer_follows, author_follows });
  const post = (visibility: "public" | "neighbor" | "mutual" | "private" | "protected") => ({ author_id: "owner", visibility });

  it("공개 글은 누구에게나, 글 주인은 어떤 글이든", () => {
    expect(replyNotifyWriter(parent("b"), post("public"))).toBe("b");
    expect(replyNotifyWriter(parent("owner"), post("private"))).toBe("owner");
    expect(replyNotifyWriter(parent("owner"), post("protected"))).toBe("owner");
  });

  it("비공개·보호 글로 바뀌면 글 주인 아닌 작성자에게는 알리지 않음", () => {
    expect(replyNotifyWriter(parent("b", 1, 1), post("private"))).toBeNull();
    expect(replyNotifyWriter(parent("b", 1, 1), post("protected"))).toBeNull();
  });

  it("이웃공개는 작성자가 글 주인을 이웃으로 둘 때만, 서로이웃공개는 서로일 때만", () => {
    expect(replyNotifyWriter(parent("b", 1, 0), post("neighbor"))).toBe("b");
    expect(replyNotifyWriter(parent("b", 0, 1), post("neighbor"))).toBeNull();
    expect(replyNotifyWriter(parent("b", 1, 1), post("mutual"))).toBe("b");
    expect(replyNotifyWriter(parent("b", 1, 0), post("mutual"))).toBeNull();
  });
});

describe("고치기·지우기 권한", () => {
  const live = { user_id: "writer", deleted_at: null };
  const gone = { user_id: "writer", deleted_at: "2026-12-08T01:00:00.000Z" };

  it("고치기는 작성자만", () => {
    expect(canEditComment(live, "writer")).toBe(true);
    for (const viewer of [OWNER, "admin", "other", null]) expect(canEditComment(live, viewer)).toBe(false);
  });

  it("지우기는 작성자·글 주인·관리자", () => {
    expect(canDeleteComment(live, OWNER, as("writer"))).toBe(true);
    expect(canDeleteComment(live, OWNER, as(OWNER))).toBe(true);
    expect(canDeleteComment(live, OWNER, as("admin", true))).toBe(true);
    expect(canDeleteComment(live, OWNER, as("other"))).toBe(false);
    expect(canDeleteComment(live, OWNER, nobody)).toBe(false);
  });

  it("지운 댓글은 아무도 고치거나 지울 수 없다", () => {
    expect(canEditComment(gone, "writer")).toBe(false);
    for (const viewer of [as("writer"), as(OWNER), as("admin", true)]) expect(canDeleteComment(gone, OWNER, viewer)).toBe(false);
  });
});

describe("댓글 한 개 모양", () => {
  it("작성자·글·시각과 보는 사람 기준 권한", () => {
    const r = row({ id: "c-x", user_id: "writer", nickname: "하나", text: "좋아요" });
    expect(toComment(r, OWNER, as("writer"))).toEqual({
      id: "c-x",
      postId: "p1",
      parentId: null,
      author: { id: "writer", nickname: "하나" },
      text: "좋아요",
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deleted: false,
      canEdit: true,
      canDelete: true,
      likeCount: 0,
      liked: false,
    });
    expect(toComment(r, OWNER, nobody)).toMatchObject({ canEdit: false, canDelete: false });
  });

  it("닉네임이 없는 계정은 nickname null", () => {
    expect(toComment(row({ nickname: null }), OWNER, nobody).author).toEqual({ id: "writer", nickname: null });
  });

  it("지운 댓글은 자리만 남기고 작성자·글을 비운다(표에는 글이 남음)", () => {
    const r = row({ deleted_at: "2026-12-08T01:00:00.000Z", text: "지워질 글" });
    expect(toComment(r, OWNER, as(OWNER))).toMatchObject({ deleted: true, author: null, text: "", canEdit: false, canDelete: false });
    expect(r.text).toBe("지워질 글");
  });
});

describe("댓글 좋아요 칸(#261)", () => {
  it("좋아요 수와 내가 눌렀는지(1/0)를 likeCount·liked로", () => {
    expect(toComment(row({ like_count: 3, liked: 1 }), OWNER, as("me"))).toMatchObject({ likeCount: 3, liked: true });
    expect(toComment(row({ like_count: 3, liked: 0 }), OWNER, nobody)).toMatchObject({ likeCount: 3, liked: false });
  });

  it("'삭제된 댓글' 자리는 좋아요 줄이 남아도 0·false", () => {
    const r = row({ deleted_at: "2026-12-08T01:00:00.000Z", like_count: 5, liked: 1 });
    expect(toComment(r, OWNER, as("me"))).toMatchObject({ deleted: true, likeCount: 0, liked: false });
  });

  it("목록의 첫 댓글과 답글 모두 자기 좋아요 칸을 갖는다", () => {
    const top = row({ like_count: 2, liked: 1 });
    const reply = row({ parent_id: top.id, like_count: 1, liked: 0 });
    const { items } = toCommentPage([top], [reply], OWNER, as("me"));
    expect([items[0]?.likeCount, items[0]?.liked, items[0]?.replies[0]?.likeCount, items[0]?.replies[0]?.liked]).toEqual([2, true, 1, false]);
  });
});

describe("댓글 목록 모양", () => {
  it("첫 댓글마다 자기 답글만 오래된 순으로 담는다", () => {
    const a = row();
    const b = row();
    const a1 = row({ parent_id: a.id });
    const b1 = row({ parent_id: b.id });
    const a2 = row({ parent_id: a.id });
    const { items, nextCursor } = toCommentPage([a, b], [a1, b1, a2], OWNER, nobody);
    expect(items.map((t) => [t.id, t.replies.map((r) => r.id)])).toEqual([
      [a.id, [a1.id, a2.id]],
      [b.id, [b1.id]],
    ]);
    expect(nextCursor).toBeNull();
  });

  it("지운 첫 댓글은 답글이 남아 있으면 '삭제된 댓글' 자리로, 없으면 빠진다", () => {
    const kept = row({ deleted_at: "2026-12-08T01:00:00.000Z" });
    const dropped = row({ deleted_at: "2026-12-08T01:00:00.000Z" });
    const live = row();
    const reply = row({ parent_id: kept.id });
    const { items } = toCommentPage([kept, dropped, live], [reply], OWNER, nobody);
    expect(items.map((t) => [t.id, t.deleted, t.text, t.author])).toEqual([
      [kept.id, true, "", null],
      [live.id, false, live.text, { id: "writer", nickname: "글쓴이" }],
    ]);
    expect(items[0]?.replies.map((r) => r.id)).toEqual([reply.id]);
  });

  it("canEdit·canDelete는 보는 사람 기준(글 주인은 남의 댓글도 지움, 고치기는 못 함)", () => {
    const mine = row({ user_id: "me" });
    const theirs = row({ user_id: "other" });
    const reply = row({ parent_id: mine.id, user_id: "other" });
    const pick = (viewer: Viewer) =>
      toCommentPage([mine, theirs], [reply], OWNER, viewer).items.flatMap((t) => [t, ...t.replies]).map((c) => [c.canEdit, c.canDelete]);
    expect(pick(as("me"))).toEqual([[true, true], [false, false], [false, false]]);
    expect(pick(as(OWNER))).toEqual([[false, true], [false, true], [false, true]]);
    expect(pick(as("admin", true))).toEqual([[false, true], [false, true], [false, true]]);
    expect(pick(nobody)).toEqual([[false, false], [false, false], [false, false]]);
  });

  it(`${COMMENT_PAGE_SIZE}개를 넘게 받으면 ${COMMENT_PAGE_SIZE}개만 주고 마지막 첫 댓글의 (시각, id)가 다음 위치`, () => {
    const tops = Array.from({ length: COMMENT_PAGE_SIZE + 1 }, () => row());
    const { items, nextCursor } = toCommentPage(tops, [], OWNER, nobody);
    expect(items).toHaveLength(COMMENT_PAGE_SIZE);
    const last = tops[COMMENT_PAGE_SIZE - 1];
    expect(decodeCursor(nextCursor ?? undefined)).toEqual({ at: last?.created_at, id: last?.id });
  });

  it(`정확히 ${COMMENT_PAGE_SIZE}개면 마지막 장(nextCursor null), 댓글이 없으면 빈 목록`, () => {
    expect(toCommentPage(Array.from({ length: COMMENT_PAGE_SIZE }, () => row()), [], OWNER, nobody).nextCursor).toBeNull();
    expect(toCommentPage([], [], OWNER, nobody)).toEqual({ items: [], nextCursor: null });
  });

  it("지운 첫 댓글이 빠져도 다음 위치는 받은 50번째 행 기준(다음 장에서 겹치거나 빠지지 않음)", () => {
    const tops = Array.from({ length: COMMENT_PAGE_SIZE + 1 }, () => row());
    const lastTop = tops[COMMENT_PAGE_SIZE - 1];
    if (lastTop) lastTop.deleted_at = "2026-12-08T01:00:00.000Z";
    const { items, nextCursor } = toCommentPage(tops, [], OWNER, nobody);
    expect(items).toHaveLength(COMMENT_PAGE_SIZE - 1);
    expect(decodeCursor(nextCursor ?? undefined)?.id).toBe(lastTop?.id);
  });
});

describe("댓글 모음 모양(#263)", () => {
  const mine = (i: number): MyCommentRow => ({
    id: `m${i}`,
    post_id: "p1",
    user_id: "other",
    text: `댓글 ${i}`,
    created_at: `2026-12-09T00:00:${String(59 - i).padStart(2, "0")}.000Z`,
    nickname: i === 0 ? null : "남",
    post_title: "내 글",
  });

  it("줄 칸은 id·postId·postTitle·userId·nickname·text·at", () => {
    const { items, nextCursor } = toMyComments([mine(1)]);
    expect(items).toEqual([
      { id: "m1", postId: "p1", postTitle: "내 글", userId: "other", nickname: "남", text: "댓글 1", at: "2026-12-09T00:00:58.000Z" },
    ]);
    expect(nextCursor).toBeNull();
  });

  it("닉네임 없는 계정은 nickname null", () => {
    expect(toMyComments([mine(0)]).items[0]?.nickname).toBeNull();
  });

  it("한 장 20개, 21번째가 있으면 20번째 위치가 다음 장", () => {
    const rows = Array.from({ length: MY_COMMENTS_PAGE_SIZE + 1 }, (_, i) => mine(i + 1));
    const { items, nextCursor } = toMyComments(rows);
    expect(items).toHaveLength(MY_COMMENTS_PAGE_SIZE);
    expect(decodeCursor(nextCursor ?? undefined)).toEqual({ at: rows[MY_COMMENTS_PAGE_SIZE - 1]?.created_at, id: `m${MY_COMMENTS_PAGE_SIZE}` });
    expect(toMyComments(rows.slice(0, MY_COMMENTS_PAGE_SIZE)).nextCursor).toBeNull();
  });
});

describe("댓글 쓰기 권한 commentAudience (#329)", () => {
  const post = (viewer_follows = 0, author_follows = 0) => ({ author_id: "owner", viewer_follows, author_follows });
  it("글 주인은 어떤 값이든 쓸 수 있음", () => {
    for (const a of ["public", "neighbor", "mutual", "none"] as const) expect(canWriteComment(a, "owner", post())).toBe(true);
  });
  it("public은 누구나, none은 아무도", () => {
    expect(canWriteComment("public", "b", post())).toBe(true);
    expect(canWriteComment("none", "b", post(1, 1))).toBe(false);
  });
  it("neighbor는 쓰는 사람이 글 주인을 이웃으로 둘 때, mutual은 서로일 때", () => {
    expect(canWriteComment("neighbor", "b", post(1, 0))).toBe(true);
    expect(canWriteComment("neighbor", "b", post(0, 1))).toBe(false);
    expect(canWriteComment("mutual", "b", post(1, 1))).toBe(true);
    expect(canWriteComment("mutual", "b", post(1, 0))).toBe(false);
    expect(canWriteComment("mutual", "b", post(0, 1))).toBe(false);
  });
  it("이웃 칸을 안 읽은 경우는 이웃 아님으로", () => {
    expect(canWriteComment("neighbor", "b", { author_id: "owner" })).toBe(false);
  });
});
