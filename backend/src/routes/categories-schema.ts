// Category tree input (button_action.md 8-13 "카테고리 관리"). No Workers imports, so it is unit-tested.
// The server takes only the shape the screen makes: 2 levels, 500 in all (#73, 팀장 답 2026-12-03).
import { z } from "zod";
import type { CategorySetting } from "@api/blog-settings";
import type { BlogCategory, CategoryTree } from "@api/categories";

/** Top-level and sub-categories together (the screen's "n / 500"). */
export const CATEGORY_MAX = 500;
/** Characters of one name (categories.name CHECK). */
export const CATEGORY_NAME_MAX = 40;

const Id = z.string({ error: "카테고리 id를 글자로 보내 주세요." }).regex(/^[A-Za-z0-9_-]{1,64}$/, "카테고리 id가 올바르지 않습니다.");

const Name = z
  .string({ error: "카테고리 이름을 글자로 보내 주세요." })
  .trim()
  .min(1, "카테고리 이름을 입력해 주세요.")
  .max(CATEGORY_NAME_MAX, `카테고리 이름은 ${CATEGORY_NAME_MAX}자까지 쓸 수 있어요.`);

const DEPTH_MESSAGE = "카테고리는 2단까지 만들 수 있어요.";

/** A sub-category. An empty `children` is accepted (the screen may send it); any child under it is 400. */
const Leaf = z.strictObject({
  id: Id.optional(),
  name: Name,
  children: z.array(z.unknown()).max(0, DEPTH_MESSAGE).optional(),
});

const Node = z.strictObject({
  id: Id.optional(),
  name: Name,
  children: z.array(Leaf, { error: "하위 카테고리는 목록으로 보내 주세요." }).default([]),
});

/** PUT /api/categories body. */
export const CategoryTreeBody = z.strictObject({
  tree: z
    .array(Node, { error: "카테고리는 목록으로 보내 주세요." })
    .superRefine((tree, ctx) => {
      const total = tree.reduce((n, node) => n + 1 + node.children.length, 0);
      if (total > CATEGORY_MAX) ctx.addIssue({ code: "custom", message: `카테고리는 ${CATEGORY_MAX}개까지 만들 수 있어요.` });
      const ids = sentIds(tree);
      if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "같은 카테고리가 두 번 들어 있어요." });
    }),
});

type TreeInput = z.infer<typeof CategoryTreeBody>["tree"];

/** Ids the screen sent (existing categories), top-level and sub. */
export function sentIds(tree: { id?: string; children: { id?: string }[] }[]): string[] {
  return tree.flatMap((node) => [node.id, ...node.children.map((child) => child.id)]).filter((id): id is string => id !== undefined);
}

/** One row to save: where it sits in the tree. */
export interface CategoryRow {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
}

/** Gives new categories an id and flattens the tree into rows, top level first. */
export function toRows(tree: TreeInput, newId: () => string): { tree: CategoryTree; rows: CategoryRow[] } {
  const saved: CategoryTree = tree.map((node) => ({
    id: node.id ?? newId(),
    name: node.name,
    children: node.children.map((child) => ({ id: child.id ?? newId(), name: child.name })),
  }));
  const top = saved.map((node, position) => ({ id: node.id, parentId: null, name: node.name, position }));
  const subs = saved.flatMap((node) => node.children.map((child, position) => ({ id: child.id, parentId: node.id, name: child.name, position })));
  return { tree: saved, rows: [...top, ...subs] };
}

/** Saved ids the new rows leave out: the categories this save deletes. */
export function removedIds(saved: { id: string }[], kept: { id: string }[]): string[] {
  const keep = new Set(kept.map((row) => row.id));
  return saved.map((row) => row.id).filter((id) => !keep.has(id));
}

/** Post count of one category, from the blog list query. */
export interface CategoryCount {
  id: string;
  count: number;
  hasNew: boolean;
}

/** The blog category list: the tree in screen order, flattened, with each category's count (0 when it has no posts). */
export function toBlogCategories(rows: CategoryRow[], counts: CategoryCount[]): BlogCategory[] {
  const byId = new Map(counts.map((c) => [c.id, c]));
  const line = (id: string, parentId: string | null, name: string): BlogCategory => ({
    id,
    parentId,
    name,
    count: byId.get(id)?.count ?? 0,
    hasNew: byId.get(id)?.hasNew ?? false,
  });
  return toTree(rows).flatMap((node) => [line(node.id, null, node.name), ...node.children.map((child) => line(child.id, node.id, child.name))]);
}

/** Builds the tree from saved rows (any order). A sub-category whose parent is gone is not shown. */
export function toTree(rows: CategoryRow[]): CategoryTree {
  const byPosition = (a: CategoryRow, b: CategoryRow) => a.position - b.position;
  const top = rows.filter((row) => row.parentId === null).sort(byPosition);
  return top.map((node) => ({
    id: node.id,
    name: node.name,
    children: rows
      .filter((row) => row.parentId === node.id)
      .sort(byPosition)
      .map((child) => ({ id: child.id, name: child.name })),
  }));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The red N (8-5) of the blog category list: a post published at or after the returned time marks its category new.
 * null when the blog turned the mark off (카테고리 설정 "새 글 발행 여부", #100). published_at is
 * YYYY-MM-DDTHH:MM:SS.sssZ, the same text toISOString gives, so the two compare as text.
 */
export function newSince(setting: Pick<CategorySetting, "showNew" | "newDays">, now: number): string | null {
  return setting.showNew ? new Date(now - setting.newDays * DAY_MS).toISOString() : null;
}
