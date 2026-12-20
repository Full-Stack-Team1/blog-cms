// 버려진 사진·파일 정리 (#201): SQL 모양과 지우기 순서(D1 → R2, 사본 뒤 원본 한 번 더).
import { describe, expect, it } from "vitest";
import { CLEANUP_BATCH, REVISION_MEDIA_IDS, UNUSED_DAYS, cleanUpMedia, cleanupSql } from "../src/media-cleanup";
import { withSmallKeys } from "../src/routes/media-small";

type Row = { storage_key: string; edited_from: string | null };

/** A D1 stand-in: records the SQL it runs, and answers each DELETE with the next prepared result. */
function fakeDb(deletes: Row[][]) {
  const ran: string[] = [];
  const db = {
    prepare(sql: string) {
      return {
        sql,
        async all() {
          ran.push(sql.trimStart().slice(0, 6));
          return { results: deletes.shift() ?? [] };
        },
      };
    },
    async batch(statements: { sql: string }[]) {
      for (const s of statements) ran.push(s.sql.slice(0, 6));
      return [];
    },
  };
  return { db: db as unknown as D1Database, ran };
}

function fakeBucket(fail = false) {
  const deleted: string[][] = [];
  const bucket = {
    async delete(keys: string[]) {
      if (fail) throw new Error("R2 down");
      deleted.push(keys);
    },
  };
  return { bucket: bucket as unknown as R2Bucket, deleted };
}

describe("정리 SQL(#201)", () => {
  it("세 문장 모두 글 밖 사용(USED_OUTSIDE_POSTS)과 post_media를 봄", () => {
    const sql = cleanupSql("EXISTS (SELECT 1 FROM profile_photos pp WHERE pp.media_id = m.id)");
    for (const s of [sql.clearMark, sql.mark, sql.deleteExpired]) {
      expect(s).toContain("NOT (EXISTS (SELECT 1 FROM profile_photos pp WHERE pp.media_id = m.id))");
      expect(s).toContain("FROM post_media pm WHERE pm.media_id = m.id");
    }
  });
  it("세 문장 모두 수정 이력(post_revisions) 본문의 photo:·file:도 쓰는 중으로 봄(#374)", () => {
    const sql = cleanupSql("0");
    for (const s of [sql.clearMark, sql.mark, sql.deleteExpired]) expect(s).toContain(`m.id NOT IN (${REVISION_MEDIA_IDS})`);
    expect(REVISION_MEDIA_IDS).toContain("FROM post_revisions r, json_tree(r.doc) t");
    expect(REVISION_MEDIA_IDS).toContain("t.key = 'src'");
    expect(REVISION_MEDIA_IDS).toContain("t.value LIKE 'photo:%' OR t.value LIKE 'file:%'");
    // 표시 풀기는 NOT (안 쓰임)이라, 이력에 다시 들어간 사진(되돌리기 전 판)도 표시가 풀림
    expect(sql.clearMark.indexOf("NOT (NOT EXISTS")).toBeLessThan(sql.clearMark.indexOf("NOT IN ("));
  });
  it("7일·500개·남은 사본이 있는 원본은 안 지움", () => {
    const { deleteExpired } = cleanupSql("0");
    expect(UNUSED_DAYS).toBe(7);
    expect(CLEANUP_BATCH).toBe(500);
    expect(deleteExpired).toContain("'-7 days'");
    expect(withSmallKeys(Array.from({ length: CLEANUP_BATCH }, String)).length).toBeLessThanOrEqual(1000); // R2 delete()
    expect(deleteExpired).toContain("LIMIT 500");
    expect(deleteExpired).toContain("m.id NOT IN (SELECT edited_from FROM media WHERE edited_from IS NOT NULL)");
    expect(deleteExpired).toContain("RETURNING storage_key, edited_from");
  });
});

describe("정리 순서(#201)", () => {
  const row = (key: string, editedFrom: string | null = null): Row => ({ storage_key: key, edited_from: editedFrom });

  it("표시 풀기 → 표시 → 지우기, 지울 게 없으면 R2 안 부름", async () => {
    const { db, ran } = fakeDb([]);
    const { bucket, deleted } = fakeBucket();
    expect(await cleanUpMedia(db, bucket, "0")).toBe(0);
    expect(ran).toEqual(["UPDATE", "UPDATE", "DELETE"]);
    expect(deleted).toEqual([]);
  });
  it("D1에서 지운 키와 그 작은 사진(#629)을 R2에서 지움, 사본이 없으면 한 번만", async () => {
    const { db, ran } = fakeDb([[row("a"), row("b")]]);
    const { bucket, deleted } = fakeBucket();
    expect(await cleanUpMedia(db, bucket, "0")).toBe(2);
    expect(deleted).toEqual([["a", "small/a.webp", "b", "small/b.webp"]]);
    expect(ran.filter((s) => s === "DELETE")).toHaveLength(1);
  });
  it("사본을 지우면 한 번 더(원본), 많아야 두 번", async () => {
    const { db, ran } = fakeDb([[row("copy", "orig-id")], [row("orig", null)], [row("never")]]);
    const { bucket, deleted } = fakeBucket();
    expect(await cleanUpMedia(db, bucket, "0")).toBe(2);
    expect(deleted).toEqual([["copy", "small/copy.webp"], ["orig", "small/orig.webp"]]);
    expect(ran.filter((s) => s === "DELETE")).toHaveLength(2);
  });
  it("R2 지우기가 실패해도 D1 수는 그대로 돌려줌(로그만)", async () => {
    const { db } = fakeDb([[row("a")]]);
    const { bucket } = fakeBucket(true);
    expect(await cleanUpMedia(db, bucket, "0")).toBe(1);
  });
});
