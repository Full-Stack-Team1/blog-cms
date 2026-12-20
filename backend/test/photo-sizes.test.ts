// 글 읽기의 사진 크기 (#624): 마이그레이션을 모두 적용한 실제 SQLite에서 조회하고, 응답에 붙는 모양을 본다.
import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import type { Post } from "@api/posts";
import { PHOTO_SIZES_SQL, withPhotoSizes, type PhotoSizeRow } from "../src/routes/posts-schema";
import { addPost, migratedDb } from "./local-db";

let db: DatabaseSync;
const media = (id: string, kind: string, width: number | null, height: number | null) =>
  db.prepare("INSERT INTO media (id, owner_id, kind, mime, bytes, file_name, storage_key, width, height) VALUES (?, 'u1', ?, 'image/png', 1, 'a', ?, ?, ?)").run(id, kind, id, width, height);
const uses = (post: string, id: string) => db.prepare("INSERT INTO post_media (post_id, media_id) VALUES (?, ?)").run(post, id);
const sizes = (post: string) => db.prepare(PHOTO_SIZES_SQL).all(post) as PhotoSizeRow[];

beforeEach(() => {
  db = migratedDb();
  db.prepare("INSERT INTO users (id, email, password_hash, nickname) VALUES ('u1', 'u1@test.local', '$2b$10$x', '별명')").run();
  addPost(db, { id: "p1", title: "글" });
  addPost(db, { id: "p2", title: "다른 글" });
});

describe("글 사진의 올린 크기", () => {
  it("그 글이 쓰는 사진의 크기만 준다", () => {
    media("m1", "IMAGE", 1280, 846);
    media("m2", "IMAGE", 100, 50);
    uses("p1", "m1");
    uses("p2", "m2");
    expect(sizes("p1").map((r) => ({ ...r }))).toEqual([{ id: "m1", width: 1280, height: 846 }]);
  });
  it("크기를 모르는 사진, 첨부파일, 지워진 사진은 빠진다", () => {
    media("m1", "IMAGE", null, null);
    media("m2", "IMAGE", 100, null);
    media("f1", "FILE", null, null);
    for (const id of ["m1", "m2", "f1", "gone"]) uses("p1", id);
    expect(sizes("p1")).toEqual([]);
  });
  it("응답에는 사진 id로 찾는 모양으로 붙고, 사진이 없으면 칸 자체가 없다", () => {
    const post = { id: "p1" } as Post;
    expect(withPhotoSizes(post, [{ id: "m1", width: 2, height: 1 }]).photoSizes).toEqual({ m1: { width: 2, height: 1 } });
    expect(withPhotoSizes(post, [])).not.toHaveProperty("photoSizes");
  });
});
