// 운영자 쪽지 (운영자 화면 /moderator/messages, 회원 상세). Types only. Admins only (role=admin).
// POST /api/admin/notes            body SendNoteBody → OperatorNote (201). 없는 회원 id는 건너뛰고, 받는 사람이 0명이면 400.
// GET  /api/admin/notes?userId=    → OperatorNote[] (그 회원이 받은 쪽지, 새 것부터 50개). userId가 없으면 최근 보낸 쪽지 50개.

export interface SendNoteBody {
  /** 1–100자 */
  title: string;
  /** 1–2000자 */
  body: string;
  /** 받는 회원 id, 1–500명(같은 id는 한 번만). */
  userIds: string[];
}

export interface OperatorNote {
  id: string;
  title: string;
  body: string;
  /** 보낸 운영자의 닉네임(없으면 아이디). */
  senderName: string | null;
  /** 받은 사람 수. */
  recipientCount: number;
  createdAt: string;
  /** userId로 물었을 때만: 그 회원이 읽은 시각(안 읽었으면 null). */
  readAt?: string | null;
}

// 받은 사람 쪽(블로그 메시지 목록 맨 위 "운영자" 대화). 로그인한 사람만.
// GET  /api/notes        → MyNotes (내가 받은 쪽지, 오래된 것부터 최근 100개)
// POST /api/notes/read   → null (안 읽은 쪽지를 모두 읽음으로)
export interface MyNote {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}
export interface MyNotes {
  items: MyNote[];
  /** 안 읽은 쪽지 수. */
  unread: number;
}
