// 문장 의견(#610): 입력 검사, 목록 모양과 권한, 실제 SQLite에서 이어 받기·저장 조건.
import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { decodeCursor } from "../src/http/cursor";
import {
  CreateOpinionBody, INSERT_OPINION_SQL, OPINION_PAGE_SIZE, OPINION_REPLIES_SQL, opinionTopsSql, parseOpinionId, quoteIsInPost, toOpinionPage,
  type OpinionRow,
} from "../src/routes/post-opinions-schema";
import { withdrawStatements } from "../src/routes/account-delete-schema";
import { addPost, migratedDb } from "./local-db";

const anchor = { quote: "둘째 문장", before: "첫 문장. ", after: "." };
const pass = (body: unknown) => CreateOpinionBody.safeParse(body).success;

describe("입력 검사", () => {
  it("의견은 1자부터 1000자까지(이모지는 1자), 앞뒤 빈칸은 뺀다", () => {
    expect(pass({ text: "가", anchor })).toBe(true);
    expect(pass({ text: "😀".repeat(1000), anchor })).toBe(true);
    expect(pass({ text: "가".repeat(1001), anchor })).toBe(false);
    expect(pass({ text: "  \n ", anchor })).toBe(false);
    expect(CreateOpinionBody.parse({ text: " 가 ", anchor }).text).toBe("가");
  });
  it("문장은 1~500자, 앞뒤 글자는 40자까지", () => {
    expect(pass({ text: "가", anchor: { ...anchor, quote: "나".repeat(500) } })).toBe(true);
    expect(pass({ text: "가", anchor: { ...anchor, quote: "나".repeat(501) } })).toBe(false);
    expect(pass({ text: "가", anchor: { ...anchor, quote: "  " } })).toBe(false);
    expect(pass({ text: "가", anchor: { ...anchor, before: "나".repeat(41) } })).toBe(false);
  });
  it("문장과 답글 가운데 하나만 받고, 모르는 값은 거절한다", () => {
    expect(pass({ text: "가", parentId: "abc" })).toBe(true);
    expect(pass({ text: "가" })).toBe(false);
    expect(pass({ text: "가", anchor, parentId: "abc" })).toBe(false);
    expect(pass({ text: "가", anchor, color: "red" })).toBe(false);
    expect(() => parseOpinionId("a b")).toThrow("의견을 찾을 수 없어요.");
  });
  it("글에 있는 문장만 받는다. 빈칸과 줄바꿈 차이는 넘어간다", () => {
    expect(quoteIsInPost("첫 줄\n둘째  줄", "첫 줄둘째 줄")).toBe(true);
    expect(quoteIsInPost("첫 줄", "없는 문장")).toBe(false);
  });
});

describe("저장과 목록", () => {
  let db: DatabaseSync;
  beforeEach(() => { db = migratedDb(); addPost(db, { id: "p1", title: "글", text: "첫 문장. 둘째 문장." }); addPost(db, { id: "p2", title: "다른 글" }); });
  const add = (id: string, o: { post?: string; user?: string; parent?: string | null; at?: string; deleted?: boolean } = {}) => {
    const post = o.post ?? "p1", parent = o.parent ?? null, at = o.at ?? "2026-12-20T00:00:00.000Z";
    const quote = parent ? ["", "", ""] : [anchor.quote, anchor.before, anchor.after];
    return db.prepare(INSERT_OPINION_SQL).run(id, post, o.user ?? "reader", parent, ...quote, `의견 ${id}`, at, o.deleted ? at : null, o.deleted ? "u1" : null, null, post, parent, parent, post).changes;
  };
  const page = (viewer: { id: string | null; isAdmin: boolean }, cursor: string | null = null) => {
    const c = cursor ? decodeCursor(cursor) : null;
    const tops = db.prepare(opinionTopsSql(c !== null)).all("p1", ...(c ? [c.at, c.id] : []), OPINION_PAGE_SIZE + 1) as unknown as OpinionRow[];
    const replies = db.prepare(OPINION_REPLIES_SQL).all("p1", JSON.stringify(tops.map((t) => t.id))) as unknown as OpinionRow[];
    return toOpinionPage(tops, replies, "u1", viewer);
  };
  const guest = { id: null, isAdmin: false };

  it("오래된 순으로 나오고 답글은 그 의견 아래에 있다", () => {
    add("b", { at: "2026-12-20T00:00:02.000Z" }); add("a", { at: "2026-12-20T00:00:01.000Z" }); add("r", { parent: "a", user: "u1" });
    const { threads, nextCursor } = page(guest);
    expect(threads.map((t) => [t.id, t.replies.map((r) => r.id)])).toEqual([["a", ["r"]], ["b", []]]);
    expect(threads[0].anchor).toEqual(anchor);
    expect(nextCursor).toBeNull();
  });
  it("50개는 한 쪽이고, 51개째는 같은 시각이어도 빠짐없이 다음 쪽에 나온다", () => {
    for (let i = 0; i < 50; i += 1) add(`o${String(i).padStart(2, "0")}`);
    expect(page(guest).nextCursor).toBeNull();
    add("o50");
    const first = page(guest);
    expect(first.threads).toHaveLength(50);
    expect(page(guest, first.nextCursor).threads.map((t) => t.id)).toEqual(["o50"]);
  });
  it("지운 의견은 답글이 있을 때만 글쓴이와 글 없이 남는다", () => {
    add("alone", { deleted: true }); add("kept"); add("r", { parent: "kept" });
    db.exec("UPDATE post_opinions SET deleted_at = '2026-12-20T01:00:00.000Z' WHERE id = 'kept'");
    const { threads } = page(guest);
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({ id: "kept", deleted: true, author: null, text: "", canDelete: false });
  });
  it("쓴 사람·글 주인·운영자만 지울 수 있다", () => {
    add("a");
    const can = (id: string | null, isAdmin = false) => page({ id, isAdmin }).threads[0].canDelete;
    expect([can("reader"), can("u1"), can("admin", true), can("other"), can(null)]).toEqual([true, true, true, false, false]);
  });
  it("댓글을 막은 글, 휴지통의 글, 없는 의견·다른 글의 의견·답글에 다는 답글은 저장되지 않는다", () => {
    expect(add("a")).toBe(1);
    expect(add("r", { parent: "a" })).toBe(1);
    expect(add("x1", { parent: "none" })).toBe(0);
    expect(add("x2", { parent: "r" })).toBe(0);
    expect(add("x3", { parent: "a", post: "p2" })).toBe(0);
    db.exec("UPDATE posts SET allow_comment = 0 WHERE id = 'p1'");
    expect(add("x4")).toBe(0);
    db.exec("UPDATE posts SET allow_comment = 1, deleted_at = '2026-12-20T00:00:00.000Z' WHERE id = 'p1'");
    expect(add("x5")).toBe(0);
  });
  it("글을 완전히 지우면 의견도 지워지고, 탈퇴하면 내 의견의 글이 비워진다", () => {
    add("a"); add("mine", { post: "p2", user: "gone" });
    db.exec("PRAGMA foreign_keys = ON; DELETE FROM posts WHERE id = 'p1'");
    const sql = withdrawStatements(new Set()).find((s) => s.includes("post_opinions"))!;
    db.prepare(sql).run({ 1: "gone" } as never);
    expect(db.prepare("SELECT id, text, deleted_at IS NOT NULL AS gone FROM post_opinions").all()).toEqual([{ id: "mine", text: "", gone: 1 }]);
  });
});
