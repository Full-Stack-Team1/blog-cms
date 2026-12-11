// 문의하기·고객센터 (#435, button_action.md 8-19·10-9). Types only.
// GET  /api/support/threads                         → SupportThread[] (로그인, 내 문의, 최근 대화부터)
// POST /api/support/threads  NewSupportThread       → SupportThreadDetail (201)
// GET  /api/support/threads/:id                     → SupportThreadDetail (내 것만, 아니면 404; 회원 읽음 표시)
// POST /api/support/threads/:id/messages { body }   → SupportMessage (201; 닫힌 문의는 409)
// GET  /api/admin/support/threads?status=&page=     → AdminSupportPage (관리자, 20개씩)
// GET  /api/admin/support/threads/:id               → SupportThreadDetail (운영자 읽음 표시)
// POST /api/admin/support/threads/:id/messages      → SupportMessage (201; 상태 answered)
// PATCH /api/admin/support/threads/:id { status }   → SupportThreadDetail ("closed" | "open")

export type SupportStatus = "open" | "answered" | "closed";

export interface SupportThread {
  id: string;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  lastMessageAt: string;
  /** 보는 쪽(회원이면 운영자 답, 운영자면 회원 말)이 아직 읽지 않은 말이 있다. */
  unread: boolean;
  /** 문의한 회원(운영자 화면용). */
  userId: string;
  userName: string | null;
}

export interface SupportMessage {
  id: string;
  fromStaff: boolean;
  body: string;
  createdAt: string;
}

export interface SupportThreadDetail extends SupportThread {
  messages: SupportMessage[];
}

export interface AdminSupportPage {
  items: SupportThread[];
  total: number;
  page: number;
  pageSize: number;
  /** 상태별 개수(탭). */
  counts: Record<SupportStatus, number>;
}

export interface NewSupportThread {
  /** 1–100자 */
  subject: string;
  /** 1–2000자 */
  body: string;
}
