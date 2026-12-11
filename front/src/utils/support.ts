// 문의하기·고객센터 (#435, button_action.md 8-19·10-9, 서버 api/support.ts). 회원의 1:1 문의와 운영자 답변.
// 로컬 로그인 모드(vite dev, 서버 없음)는 더미 문의 1개로 같은 화면을 쓰고, 쓰기는 이 탭에서만 기억한다.
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";

export type SupportStatus = "open" | "answered" | "closed";
/** 서버 api/support.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type SupportThread = { id: string; subject: string; status: SupportStatus; createdAt: string; lastMessageAt: string; unread: boolean; userId: string; userName: string | null };
export type SupportMessage = { id: string; fromStaff: boolean; body: string; createdAt: string };
export type SupportThreadDetail = SupportThread & { messages: SupportMessage[] };
export type AdminSupportPage = { items: SupportThread[]; total: number; page: number; pageSize: number; counts: Record<SupportStatus, number> };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export const SUPPORT_SUBJECT_MAX = 100;
export const SUPPORT_BODY_MAX = 2000;
/** 대화를 열어 둔 동안 새 말을 확인하는 간격. */
export const SUPPORT_POLL_MS = 10_000;
export const STATUS_LABELS: Record<SupportStatus, string> = { open: "답변 대기", answered: "답변 옴", closed: "닫힘" };
export const ADMIN_STATUS_LABELS: Record<SupportStatus, string> = { open: "답변 대기", answered: "답변함", closed: "닫힘" };

const failed = <T>(r: { error: string | null; status: number; fields: { message: string }[] }, fallback: string): Loaded<T> => ({
  ok: false, error: r.fields[0]?.message ?? r.error ?? fallback, status: r.status,
});
const got = <T>(r: { ok: boolean; data: T; error: string | null; status: number; fields: { message: string }[] }, fallback: string): Loaded<T> =>
  r.ok && r.data ? { ok: true, data: r.data } : failed(r, fallback);

// ---- 로컬 로그인 모드 ----
const LOCAL: SupportThreadDetail[] = [{
  id: "support-1", subject: "블로그 이름을 바꾸고 싶어요", status: "answered", createdAt: "2026-12-11T03:00:00.000Z", lastMessageAt: "2026-12-11T04:00:00.000Z",
  unread: true, userId: "me", userName: "나",
  messages: [
    { id: "m1", fromStaff: false, body: "블로그 이름은 어디서 바꾸나요?", createdAt: "2026-12-11T03:00:00.000Z" },
    { id: "m2", fromStaff: true, body: "설정 → 블로그 정보에서 바꿀 수 있어요.", createdAt: "2026-12-11T04:00:00.000Z" },
  ],
}];
const summary = ({ messages: _m, ...t }: SupportThreadDetail): SupportThread => t;
const localFind = (id: string): Loaded<SupportThreadDetail> => {
  const t = LOCAL.find((x) => x.id === id);
  return t ? { ok: true, data: structuredClone(t) } : { ok: false, error: "문의를 찾을 수 없어요.", status: 404 };
};
const localAdd = (id: string, fromStaff: boolean, body: string): Loaded<SupportMessage> => {
  const t = LOCAL.find((x) => x.id === id);
  if (!t) return { ok: false, error: "문의를 찾을 수 없어요.", status: 404 };
  if (t.status === "closed") return { ok: false, error: "닫힌 문의예요. 새 문의를 남겨 주세요.", status: 409 };
  const m = { id: crypto.randomUUID(), fromStaff, body: body.trim(), createdAt: new Date().toISOString() };
  t.messages.push(m);
  t.status = fromStaff ? "answered" : "open";
  t.lastMessageAt = m.createdAt;
  t.unread = false;
  return { ok: true, data: m };
};

// ---- 회원 ----
export async function loadMyThreads(): Promise<Loaded<SupportThread[]>> {
  if (usesLocalAuth()) return { ok: true, data: LOCAL.map(summary) };
  return got(await api<SupportThread[]>("GET", "/api/support/threads"), "문의를 불러오지 못했어요.");
}

export async function startThread(subject: string, body: string): Promise<Loaded<SupportThreadDetail>> {
  if (usesLocalAuth()) {
    const now = new Date().toISOString();
    const t: SupportThreadDetail = { id: crypto.randomUUID(), subject: subject.trim(), status: "open", createdAt: now, lastMessageAt: now, unread: false, userId: "me", userName: "나", messages: [] };
    LOCAL.unshift(t);
    localAdd(t.id, false, body);
    return localFind(t.id);
  }
  return got(await api<SupportThreadDetail>("POST", "/api/support/threads", { subject, body }), "문의를 보내지 못했어요.");
}

export async function loadMyThread(id: string): Promise<Loaded<SupportThreadDetail>> {
  if (usesLocalAuth()) {
    const t = LOCAL.find((x) => x.id === id);
    if (t) t.unread = false;
    return localFind(id);
  }
  return got(await api<SupportThreadDetail>("GET", `/api/support/threads/${encodeURIComponent(id)}`), "문의를 불러오지 못했어요.");
}

export async function sendMyMessage(id: string, body: string): Promise<Loaded<SupportMessage>> {
  if (usesLocalAuth()) return localAdd(id, false, body);
  return got(await api<SupportMessage>("POST", `/api/support/threads/${encodeURIComponent(id)}/messages`, { body }), "보내지 못했어요.");
}

// ---- 운영자 ----
export async function loadAdminThreads(status: SupportStatus | "all", page: number): Promise<Loaded<AdminSupportPage>> {
  if (usesLocalAuth()) {
    const items = LOCAL.filter((t) => status === "all" || t.status === status).map(summary);
    const counts = { open: 0, answered: 0, closed: 0 };
    for (const t of LOCAL) counts[t.status] += 1;
    return { ok: true, data: { items, total: items.length, page, pageSize: 20, counts } };
  }
  return got(await api<AdminSupportPage>("GET", `/api/admin/support/threads?status=${status}&page=${page}`), "문의를 불러오지 못했어요.");
}

export async function loadAdminThread(id: string): Promise<Loaded<SupportThreadDetail>> {
  if (usesLocalAuth()) return localFind(id);
  return got(await api<SupportThreadDetail>("GET", `/api/admin/support/threads/${encodeURIComponent(id)}`), "문의를 불러오지 못했어요.");
}

export async function sendStaffMessage(id: string, body: string): Promise<Loaded<SupportMessage>> {
  if (usesLocalAuth()) return localAdd(id, true, body);
  return got(await api<SupportMessage>("POST", `/api/admin/support/threads/${encodeURIComponent(id)}/messages`, { body }), "답변을 보내지 못했어요.");
}

export async function setThreadStatus(id: string, status: "closed" | "open"): Promise<Loaded<SupportThreadDetail>> {
  if (usesLocalAuth()) {
    const t = LOCAL.find((x) => x.id === id);
    if (!t) return { ok: false, error: "문의를 찾을 수 없어요." };
    t.status = status === "closed" ? "closed" : t.messages.at(-1)?.fromStaff ? "answered" : "open";
    return localFind(id);
  }
  return got(await api<SupportThreadDetail>("PATCH", `/api/admin/support/threads/${encodeURIComponent(id)}`, { status }), "바꾸지 못했어요.");
}

/** "12.11 13:00" (한국 시각). */
export function supportTime(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}
