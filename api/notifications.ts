// 알림 (button_action.md 8-9 알림, 8-10 내 소식). Types only.

/** like: someone liked my post · comment: someone commented on my post · neighbor: someone added me as a neighbor. */
export type NotificationKind = "like" | "comment" | "neighbor";

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  /** Who did it. Name and photo come from the users API once it exists. */
  actorId: string;
  /** The post it is about (like, comment); null for neighbor. */
  postId: string | null;
  /** ISO 8601 UTC. */
  at: string;
  read: boolean;
}

/** GET /api/notifications?cursor= → data (nextCursor comes with it; null on the last page). */
export interface NotificationPage {
  items: NotificationItem[];
  /** All my unread notifications, for the red dot on 🔔. */
  unreadCount: number;
}

/** POST /api/notifications/read: the given ids, or all of mine when ids is left out. */
export interface ReadNotificationsBody {
  ids?: string[];
}

/** POST /api/notifications/read, DELETE /api/notifications, DELETE /api/notifications/:id answer { data: null }. */
