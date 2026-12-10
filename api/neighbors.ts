// 이웃 (button_action.md 8-7 이웃목록, 8-2·8-5 [이웃추가], 8-15 서로이웃 신청). Types only.
// 서로이웃 = both users added each other (8-7); it is worked out, not stored.

/** out: people I added (내가 추가한) · in: people who added me (나를 추가한). */
export type NeighborDirection = "out" | "in";

export interface NeighborItem {
  /** The other user. Name and photo come from the users API once it exists. */
  userId: string;
  mutual: boolean;
  /** When the neighbor link of this list was made (ISO 8601 UTC). */
  addedAt: string;
  /** My group for this neighbor (out only); null when ungrouped. */
  groupId: string | null;
}

/** GET /api/neighbors?direction=out|in&cursor= → data (nextCursor comes with it). Newest first (이웃추가순). */
export interface NeighborPage {
  items: NeighborItem[];
  /** "n명" on the screen. */
  total: number;
}

/** GET /api/neighbors/requests → data: people who added me but I have not added back, newest first. */
export interface NeighborRequest {
  userId: string;
  requestedAt: string;
}

/** POST /api/neighbors/:userId → data. */
export interface NeighborAdded {
  userId: string;
  mutual: boolean;
}

/** POST /api/neighbor-groups body and answer. */
export interface NeighborGroupBody {
  name: string;
}
export interface NeighborGroup {
  id: string;
  name: string;
}

/** GET /api/neighbor-groups → data: my groups, oldest first, with how many neighbors each holds. */
export interface NeighborGroupItem extends NeighborGroup {
  count: number;
}

/** PATCH /api/neighbors/:userId body (⋮ 그룹 이동): one of my groups, or null for 그룹 없음. */
export interface NeighborGroupMove {
  groupId: string | null;
}
