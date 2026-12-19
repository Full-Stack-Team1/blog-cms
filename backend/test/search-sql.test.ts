// 검색 정렬을 실제 SQLite에서 확인한다 (#609): 정확도순 순서, 이어 받기, 공개 범위.
import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import type { SearchSort } from "@api/search";
import { decodeCursor } from "../src/http/cursor";
import { SEARCH_PAGE_SIZE, searchSql, toSearchPage, type SearchRow } from "../src/routes/search-schema";
import { addPost, migratedDb } from "./local-db";

let db: DatabaseSync;
beforeEach(() => { db = migratedDb(); });
const find = (q: string | null, sort: SearchSort, cursor: string | null = null) => {
  const { sql, binds } = searchSql({ q, topic: null, sort, cursor: cursor ? decodeCursor(cursor) : null });
  return toSearchPage(db.prepare(sql).all(...binds) as unknown as SearchRow[]);
};
const ids = (q: string | null, sort: SearchSort) => find(q, sort).items.map((i) => i.id);

describe("정확도순", () => {
  it("제목이 같음 → 제목이 시작 → 제목에 있음 → 태그가 같음 → 본문에만, 같은 단계는 최신순", () => {
    addPost(db, { id: "text-new", title: "여행기", text: "제주 이야기", at: "2026-12-19T00:00:00.000Z" });
    addPost(db, { id: "tag", title: "섬", text: "제주 바다", at: "2026-12-02T00:00:00.000Z", tags: ["제주"] });
    addPost(db, { id: "has", title: "겨울 제주", at: "2026-12-03T00:00:00.000Z" });
    addPost(db, { id: "starts-old", title: "제주 맛집", at: "2026-12-04T00:00:00.000Z" });
    addPost(db, { id: "starts-new", title: "제주 날씨", at: "2026-12-05T00:00:00.000Z" });
    addPost(db, { id: "same", title: "제주", at: "2026-01-01T00:00:00.000Z" });
    addPost(db, { id: "none", title: "부산", text: "부산" });
    expect(ids("제주", "accuracy")).toEqual(["same", "starts-new", "starts-old", "has", "tag", "text-new"]);
    expect(ids("제주", "latest")[0]).toBe("text-new");
  });
  it("영문 대소문자를 가리지 않고, #을 붙여도 태그로 본다", () => {
    addPost(db, { id: "text", title: "글", text: "react와 #react", at: "2026-12-19T00:00:00.000Z" });
    addPost(db, { id: "tag", title: "훅", text: "#react", tags: ["React"] });
    addPost(db, { id: "same", title: "React", text: "#react" });
    expect(ids("REACT", "accuracy")).toEqual(["same", "tag", "text"]);
    expect(ids("#react", "accuracy")[0]).toBe("tag");
  });
  it("검색어가 없으면 최신순과 같다", () => {
    addPost(db, { id: "a", title: "가", at: "2026-12-01T00:00:00.000Z" });
    addPost(db, { id: "b", title: "나", at: "2026-12-02T00:00:00.000Z" });
    expect(ids(null, "accuracy")).toEqual(["b", "a"]);
  });
  it("여러 쪽을 이어 받아도 빠지거나 겹치지 않고, 단계가 쪽 경계를 넘어도 순서가 이어진다", () => {
    for (let i = 0; i < SEARCH_PAGE_SIZE + 5; i++) addPost(db, { id: `t${i}`, title: i % 2 ? `제주 ${i}` : `겨울 제주 ${i}`, at: "2026-12-01T00:00:00.000Z" });
    const one = find("제주", "accuracy");
    const two = find("제주", "accuracy", one.nextCursor);
    const all = [...one.items, ...two.items];
    expect(new Set(all.map((i) => i.id)).size).toBe(SEARCH_PAGE_SIZE + 5);
    expect(two.nextCursor).toBeNull();
    const starts = all.map((i) => i.title.startsWith("제주"));
    expect(starts.lastIndexOf(true)).toBeLessThan(starts.indexOf(false));
  });
  it("비공개 글과 검색을 끈 글은 나오지 않는다", () => {
    addPost(db, { id: "private", title: "제주", visibility: "private" });
    addPost(db, { id: "off", title: "제주", allowSearch: 0 });
    expect(ids("제주", "accuracy")).toEqual([]);
  });
});
