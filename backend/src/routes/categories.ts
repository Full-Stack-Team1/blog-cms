// 카테고리 API, mounted at /api/categories (button_action.md 8-13 "카테고리 관리", 1-3 발행 창의 카테고리 상자).
// One categories row per category; category_trees keeps one revision per user for the whole tree (If-Match).
// [변경사항 저장] sends the whole tree, so a save writes every row it sent and deletes the ones it left out.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { CategoryTree } from "@api/categories";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { CategoryTreeBody, sentIds, toRows, toTree, type CategoryRow } from "./categories-schema";

export const categoriesRouter = Router();

/** A user who never saved has an empty tree at revision 1 (no category_trees row yet). */
const FIRST_REVISION = 1;

async function load(userId: string): Promise<{ rows: CategoryRow[]; revision: number; saved: boolean }> {
  const [rows, tree] = await env.DB.batch([
    env.DB.prepare("SELECT id, parent_id AS parentId, name, position FROM categories WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT revision FROM category_trees WHERE user_id = ?").bind(userId),
  ]);
  const revision = (tree?.results[0] as { revision: number } | undefined)?.revision;
  return { rows: (rows?.results ?? []) as CategoryRow[], revision: revision ?? FIRST_REVISION, saved: revision !== undefined };
}

/** 내 카테고리 (발행 창 카테고리 상자, 블로그 관리 > 카테고리). */
categoriesRouter.get("/", async (_req, res) => {
  const { rows, revision } = await load(requireUser(res));
  ok(res, toTree(rows), { revision });
});

/** [변경사항 저장]: the whole tree in order. New categories get an id; ids left out are deleted. */
categoriesRouter.put("/", idempotent, async (req, res) => {
  const userId = requireUser(res);
  const expected = parseIfMatch(req.get("If-Match"));
  const body = parseInput(CategoryTreeBody, req.body);
  const current = await load(userId);
  if (current.revision !== expected) throw revisionConflict(current.revision);

  const mine = new Set(current.rows.map((row) => row.id));
  if (sentIds(body.tree).some((id) => !mine.has(id))) throw new ApiError(400, "VALIDATION_FAILED", "없는 카테고리가 들어 있어요.");

  const { tree, rows } = toRows(body.tree, () => crypto.randomUUID());
  const writes = [
    // Every sent row, inserted or moved/renamed. The rows travel as one JSON value (D1 allows 100 values per query).
    // Only this user's rows are updated; a sent id was checked above, this guards the moment between.
    env.DB.prepare(
      `INSERT INTO categories (id, user_id, parent_id, name, position)
       SELECT json_extract(value, '$.id'), ?, json_extract(value, '$.parentId'), json_extract(value, '$.name'), json_extract(value, '$.position')
         FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET parent_id = excluded.parent_id, name = excluded.name, position = excluded.position
       WHERE categories.user_id = excluded.user_id`,
    ).bind(userId, JSON.stringify(rows)),
    // Categories left out of the tree. (When posts reach this branch: 409 when one of them still has posts, #73.)
    env.DB.prepare("DELETE FROM categories WHERE user_id = ? AND id NOT IN (SELECT value FROM json_each(?))").bind(
      userId,
      JSON.stringify(rows.map((row) => row.id)),
    ),
    // Last: decides success. A stale If-Match changes no row, so saveOnce undoes the writes above.
    current.saved
      ? env.DB.prepare(
          "UPDATE category_trees SET revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND revision = ?",
        ).bind(userId, expected)
      : env.DB.prepare("INSERT INTO category_trees (user_id, revision) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING").bind(userId, expected + 1),
  ];

  if (await saveOnce<CategoryTree>(res, writes, tree, { revision: expected + 1 })) return;
  // Someone saved between our read and write.
  throw revisionConflict((await load(userId)).revision);
});
