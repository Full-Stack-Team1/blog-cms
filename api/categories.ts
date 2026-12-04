// 카테고리 (button_action.md 8-13 "카테고리 관리", 8-5, 1-3). Types only.
// 2단까지(카테고리 > 하위 카테고리), 위·하위를 합쳐 500개까지.

/** A sub-category. It has no children (2 levels only). */
export interface CategoryLeaf {
  id: string;
  name: string;
}

/** A top-level category with its sub-categories, in screen order. */
export interface CategoryNode extends CategoryLeaf {
  children: CategoryLeaf[];
}

/** GET /api/categories → data (revision comes with it, for the next If-Match). */
export type CategoryTree = CategoryNode[];

/** A sub-category as sent. No id = a new one. */
export interface CategoryLeafInput {
  id?: string;
  name: string;
}

/** A top-level category as sent. No id = a new one. */
export interface CategoryNodeInput extends CategoryLeafInput {
  children?: CategoryLeafInput[];
}

/**
 * PUT /api/categories body ([변경사항 저장]): the whole tree in order. Ids left out are deleted.
 * Needs Idempotency-Key and If-Match; answers the saved tree (new ones with their ids) and the next revision.
 */
export interface CategoryTreeBody {
  tree: CategoryNodeInput[];
}
