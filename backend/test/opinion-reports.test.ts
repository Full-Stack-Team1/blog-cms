// 문장 의견의 신고와 블로그 관리 (#622): 마이그레이션을 모두 적용한 실제 SQLite에서 목록·휴지통·복구·영구 삭제·신고 조회.
import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { BLOCKED_SQL, PICKED_OPINIONS_SQL, deleteBlockedSql, deleteSql, manageListSql, restoreSql, trashSql, type ManagedTable } from "../src/routes/manage-comments-sql";
import type { ManageCommentView } from "../src/routes/manage-comments-schema";
import { toOpinion, type OpinionRow } from "../src/routes/post-opinions-schema";
import { REPORT_COLUMNS, REPORT_FROM, ownTarget, reportTargetNotFound, type ReportRow } from "../src/routes/reports-schema";
import { addPost, migratedDb } from "./local-db";

const NOW = "2026-12-20T09:00:00.000Z";
let db: DatabaseSync;
const at = (minute: number) => `2026-12-20T00:${String(minute).padStart(2, "0")}:00.000Z`;

/** me = u1 (글 주인). p1·p2는 내 글, p3은 남의 글. */
beforeEach(() => {
  db = migratedDb();
  for (const id of ["u1", "u2"]) db.prepare("INSERT INTO users (id, email, password_hash, nickname) VALUES (?, ?, '$2b$10$x', ?)").run(id, `${id}@test.local`, `별명${id}`);
  addPost(db, { id: "p1", title: "내 글" });
  addPost(db, { id: "p2", title: "내 다른 글" });
  addPost(db, { id: "p3", title: "남의 글", author: "u2" });
});
type Row = { post?: string; user?: string; parent?: string; at?: string; text?: string; deletedBy?: string; spam?: string };
const comment = (id: string, r: Row = {}) =>
  db.prepare("INSERT INTO comments (id, post_id, user_id, parent_id, text, created_at, deleted_at, deleted_by, spam) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, r.post ?? "p1", r.user ?? "u2", r.parent ?? null, r.text ?? id, r.at ?? at(0), r.deletedBy ? NOW : null, r.deletedBy ?? null, r.spam ?? null);
const opinion = (id: string, r: Row = {}) =>
  db.prepare("INSERT INTO post_opinions (id, post_id, user_id, parent_id, quote, text, created_at, deleted_at, deleted_by, spam) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, r.post ?? "p1", r.user ?? "u2", r.parent ?? null, r.parent ? "" : "고른 문장", r.text ?? id, r.at ?? at(0), r.deletedBy ? NOW : null, r.deletedBy ?? null, r.spam ?? null);
const report = (id: string, type: string, target: string, isOpinion: 0 | 1, status = "pending") =>
  db.prepare("INSERT INTO reports (id, reporter_id, target_type, target_id, reason, is_opinion, status, resolved_by, resolved_at, resolve_reason) VALUES (?, 'u1', ?, ?, 'spam', ?, ?, ?, ?, ?)")
    .run(id, type, target, isOpinion, status, ...(status === "pending" ? [null, null, null] : ["admin", NOW, "확인"]));

const list = (trash = false, view: ManageCommentView = "all", q = "", offset = 0, limit = 20) => {
  const sql = manageListSql(trash, view);
  const rows = db.prepare(sql.page).all("u1", q, limit, offset) as { id: string; quote: string | null; reply_count: number; nickname: string }[];
  return { rows, ids: rows.map((r) => r.id), total: (db.prepare(sql.count).get("u1", q) as { n: number }).n };
};
const put = (sql: string, ids: string[], ...more: string[]) => Number(db.prepare(sql).run(JSON.stringify(ids), "u1", ids.length, ...more).changes);
const gone = (table: ManagedTable) => (db.prepare(`SELECT id FROM ${table} WHERE deleted_at IS NOT NULL ORDER BY id`).all() as { id: string }[]).map((r) => r.id);

describe("댓글 관리 목록", () => {
  it("댓글과 문장 의견을 최신순으로 함께, 남의 글 것은 빼고", () => {
    comment("c1", { at: at(1) }); opinion("o1", { at: at(2) }); comment("c2", { at: at(3), post: "p2" }); opinion("o2", { at: at(4), parent: "o1" });
    comment("cx", { post: "p3" }); opinion("ox", { post: "p3" });
    expect(list()).toMatchObject({ ids: ["o2", "c2", "o1", "c1"], total: 4 });
    expect(list().rows.map((r) => r.quote)).toEqual(["고른 문장", null, "고른 문장", null]);
    expect(list().rows[0].nickname).toBe("별명u2");
  });
  it("보기: 댓글 · 답글 · 문장 의견", () => {
    comment("c1"); comment("c1r", { parent: "c1", at: at(1) }); opinion("o1"); opinion("o1r", { parent: "o1", at: at(1) });
    expect(list(false, "comment").ids).toEqual(["c1"]);
    expect(list(false, "reply").ids).toEqual(["c1r"]);
    expect(list(false, "opinion").ids).toEqual(["o1r", "o1"]);
  });
  it("쪽을 나눠도 겹치거나 빠지지 않고, 검색은 두 표 모두에서 찾는다", () => {
    for (let i = 0; i < 5; i += 1) { comment(`c${i}`, { at: at(i), text: i % 2 ? "50% 할인" : "보통" }); opinion(`o${i}`, { at: at(i), text: i % 2 ? "50% 할인" : "보통" }); }
    const pages = [0, 4, 8].flatMap((offset) => list(false, "all", "", offset, 4).ids);
    expect(new Set(pages).size).toBe(10);
    expect(list(false, "all", "50% 할")).toMatchObject({ total: 4 });
    expect(list(false, "all", "없는 말")).toMatchObject({ total: 0, ids: [] });
  });
  it("답글 수는 살아 있는 것과 내 휴지통 것만", () => {
    opinion("o1"); opinion("a", { parent: "o1" }); opinion("b", { parent: "o1", deletedBy: "u1" }); opinion("c", { parent: "o1", deletedBy: "u2" });
    expect(list(false, "opinion").rows.find((r) => r.id === "o1")?.reply_count).toBe(2);
  });
  it("휴지통은 내가 지운 것만, 차단된 글목록은 그 가운데 스팸에 걸린 것만", () => {
    opinion("mine", { deletedBy: "u1" }); opinion("writer", { deletedBy: "u2" }); opinion("spam", { deletedBy: "u1", spam: '["body"]', at: at(1) }); comment("cspam", { deletedBy: "u1", spam: '["ip"]' });
    expect(list(true).ids).toEqual(["spam", "mine", "cspam"]);
    const blocked = db.prepare(BLOCKED_SQL.page).all("u1", 20, 0) as { id: string; spam: string; quote: string | null }[];
    expect(blocked.map((r) => [r.id, r.spam])).toEqual([["spam", '["body"]'], ["cspam", '["ip"]']]);
    expect((db.prepare(BLOCKED_SQL.count).get("u1") as { n: number }).n).toBe(2);
  });
});

describe("휴지통 · 복구 · 영구 삭제", () => {
  it("고른 id 가운데 의견만 가려낸다", () => {
    comment("c1"); opinion("o1");
    expect(db.prepare(PICKED_OPINIONS_SQL).all(JSON.stringify(["c1", "o1", "none"]))).toEqual([{ id: "o1" }]);
  });
  it("휴지통으로 옮기고 되살리면 스팸 표시도 없어진다", () => {
    opinion("o1", { spam: '["body"]' });
    expect(put(trashSql("post_opinions"), ["o1"], NOW)).toBe(1);
    expect(db.prepare("SELECT deleted_at, deleted_by FROM post_opinions").get()).toEqual({ deleted_at: NOW, deleted_by: "u1" });
    expect(put(restoreSql("post_opinions"), ["o1"])).toBe(1);
    expect(db.prepare("SELECT deleted_at, deleted_by, spam FROM post_opinions").get()).toEqual({ deleted_at: null, deleted_by: null, spam: null });
  });
  it("하나라도 남의 글·남이 지운 것·이미 지운 것이면 아무것도 바꾸지 않는다", () => {
    opinion("o1"); opinion("other", { post: "p3" }); opinion("already", { deletedBy: "u1" }); opinion("writer", { deletedBy: "u2" });
    for (const bad of ["other", "already", "none"]) expect(put(trashSql("post_opinions"), ["o1", bad], NOW)).toBe(0);
    expect(put(restoreSql("post_opinions"), ["already", "writer"])).toBe(0);
    expect(gone("post_opinions")).toEqual(["already", "writer"]);
  });
  it("영구 삭제는 딸린 답글까지, 살아 있는 의견은 지우지 않는다", () => {
    opinion("o1", { deletedBy: "u1" }); opinion("o1r", { parent: "o1" }); opinion("o2");
    expect(put(deleteSql("post_opinions"), ["o2"])).toBe(0);
    expect(put(deleteSql("post_opinions"), ["o1"])).toBe(2);
    expect(db.prepare("SELECT id FROM post_opinions").all()).toEqual([{ id: "o2" }]);
  });
  it("답글이라도 신고 처리 중이면 막고, 처리가 끝나면 지운다", () => {
    opinion("o1", { deletedBy: "u1" }); opinion("o1r", { parent: "o1" });
    report("r1", "comment", "o1r", 1);
    expect(put(deleteSql("post_opinions"), ["o1"])).toBe(0);
    expect(db.prepare(deleteBlockedSql("post_opinions")).get(JSON.stringify(["o1"]), "u1", 1)).toEqual({ hit: 1 });
    db.exec("DELETE FROM reports"); report("r2", "comment", "o1r", 1, "dismissed");
    expect(put(deleteSql("post_opinions"), ["o1"])).toBe(2);
  });
});

describe("신고", () => {
  const load = (where = "1 = 1") => db.prepare(`SELECT ${REPORT_COLUMNS} ${REPORT_FROM} WHERE ${where} ORDER BY r.id`).all() as unknown as ReportRow[];
  it("의견 신고는 opinion으로 나오고 쓴 사람과 앞부분이 붙는다", () => {
    comment("c1", { text: "댓글 글" }); opinion("o1", { text: "의견 글" });
    report("r1", "comment", "c1", 0); report("r2", "comment", "o1", 1); report("r3", "post", "p3", 0);
    expect(load().map((r) => [r.target_type, r.owner_id, r.owner_name, r.preview])).toEqual([
      ["comment", "u2", "별명u2", "댓글 글"], ["opinion", "u2", "별명u2", "의견 글"], ["post", "u2", "별명u2", "남의 글"],
    ]);
    expect(load("r.target_type IN ('comment', 'opinion')").map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(load("r.target_type = 'comment'").map((r) => r.id)).toEqual(["r1"]);
  });
  it("처리 전 같은 의견을 두 번 저장할 수 없고, is_opinion은 0·1만", () => {
    report("r1", "comment", "o1", 1);
    expect(() => report("r2", "comment", "o1", 1)).toThrow(/UNIQUE/);
    expect(() => report("r3", "comment", "o2", 2 as 1)).toThrow(/CHECK/);
  });
  it("문구: 찾을 수 없음 · 내 의견", () => {
    expect(reportTargetNotFound("opinion").message).toBe("신고할 의견을 찾을 수 없어요.");
    expect(ownTarget("opinion").message).toBe("내가 쓴 의견은 신고할 수 없어요.");
  });
  it("[신고]는 로그인한 사람에게, 남의 지우지 않은 의견에만", () => {
    const row = { id: "o1", user_id: "u2", text: "", created_at: NOW, deleted_at: null, nickname: null } as unknown as OpinionRow;
    const can = (id: string | null, r = row) => toOpinion(r, "u1", { id, isAdmin: false }).canReport;
    expect([can("u1"), can("u3"), can("u2"), can(null), can("u3", { ...row, deleted_at: NOW })]).toEqual([true, true, false, false, false]);
  });
});
