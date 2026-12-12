// 운영자 사용자 관리·쪽지 (서버 api/users.ts AdminUser, api/admin-notes.ts).
// 서버 모드는 /api/admin/users·/api/admin/notes. 로컬 로그인 모드(vite dev, 서버 없음)는 더미 사용자(dummy/blog.ts)로 같은
// 화면을 써 볼 수 있게 하고, 만든 계정·보낸 쪽지는 이 탭이 열려 있는 동안만 기억한다.
import { api } from "@/utils/api";
import { USERS } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import type { Sanction, SanctionKind } from "@/utils/sanction";

/** 서버 AdminUser와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type StaffLevel = "admin" | "manager" | "user";
export type AdminUser = {
  id: string;
  loginId: string | null;
  nickname: string | null;
  email: string;
  role: "user" | "admin";
  /** 운영 단계 (#477). */
  staff: StaffLevel;
  /** 지금 걸려 있는 차단·활동정지 (#477). */
  sanction: Sanction | null;
  createdAt: string;
};
export type AdminUserPage = { items: AdminUser[]; total: number; page: number; pageSize: number };
export type OperatorNote = { id: string; title: string; body: string; senderName: string | null; recipientCount: number; createdAt: string; readAt?: string | null };
export type NewAccount = { nickname: string; loginId: string; email: string; password: string };

export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; fields?: { path: string; message: string }[] };

export const NOTE_TITLE_MAX = 100;
export const NOTE_BODY_MAX = 2000;
const PAGE_SIZE = 20;

/** 목록·상세에 쓸 이름: 닉네임, 없으면 아이디, 둘 다 없으면 이메일. */
export const userName = (u: AdminUser) => u.nickname ?? u.loginId ?? u.email;

// ---- 로컬 로그인 모드 ----
const localUsers: AdminUser[] = Object.values(USERS).map((u, i) => ({
  id: u.id,
  loginId: u.id,
  nickname: u.name,
  email: `${u.id}@example.com`,
  role: "user",
  staff: "user",
  sanction: null,
  createdAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
}));
const localNotes: (OperatorNote & { userIds: string[] })[] = [];
/** 로컬 모드에서 받은 사람이 읽은 쪽지: "쪽지 id|사용자 id". */
const localRead = new Set<string>();

/** 로컬 모드: 한 사용자가 받은 쪽지(오래된 것부터), 받은 사람 쪽 메시지 목록이 쓴다(utils/my-notes.ts). */
export function localNotesFor(userId: string) {
  return localNotes
    .filter((n) => n.userIds.includes(userId))
    .map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt, readAt: localRead.has(`${n.id}|${userId}`) ? n.createdAt : null }))
    .reverse();
}
export function readLocalNotes(userId: string) {
  for (const n of localNotes) if (n.userIds.includes(userId)) localRead.add(`${n.id}|${userId}`);
}

const matches = (u: AdminUser, q: string) => {
  const words = q.trim().toLowerCase();
  return !words || [u.loginId, u.nickname, u.email].some((v) => v?.toLowerCase().includes(words));
};

// ---- 서버 ----
const failed = <T>(r: { error: string | null; fields: { path: string; message: string }[] }, fallback: string): Loaded<T> => ({
  ok: false,
  error: r.error ?? fallback,
  fields: r.fields,
});

/** 사용자 목록: 가입이 늦은 순 20명씩. q는 아이디·닉네임·이메일의 일부. */
export async function loadAdminUsers(q: string, page: number): Promise<Loaded<AdminUserPage>> {
  if (usesLocalAuth()) {
    const all = [...localUsers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((u) => matches(u, q));
    return { ok: true, data: { items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: all.length, page, pageSize: PAGE_SIZE } };
  }
  const query = new URLSearchParams({ page: String(page), ...(q.trim() ? { q: q.trim() } : {}) });
  const r = await api<AdminUserPage>("GET", `/api/admin/users?${query}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "사용자 목록을 불러오지 못했어요.");
}

export async function loadAdminUser(id: string): Promise<Loaded<AdminUser>> {
  if (usesLocalAuth()) {
    const u = localUsers.find((x) => x.id === id);
    return u ? { ok: true, data: u } : { ok: false, error: "사용자를 찾을 수 없어요." };
  }
  const r = await api<AdminUser>("GET", `/api/admin/users/${encodeURIComponent(id)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "사용자를 불러오지 못했어요.");
}

export const STAFF_LABEL: Record<StaffLevel, string> = { admin: "운영자", manager: "매니저", user: "일반" };
export const SANCTION_REASON_MAX = 200;
export const SANCTION_DAYS_MAX = 3650;

const local = (id: string) => localUsers.find((x) => x.id === id);

/**
 * 권한부여 (#477, PATCH /api/admin/users/:id): 운영자·매니저·일반. 운영자만 할 수 있고, 서버가 자기 자신 해제(400)와
 * 마지막 운영자 해제(409)를 막고 그 이유를 문장으로 돌려준다. 로컬 모드는 더미 사용자 목록에서 바꾼다.
 */
export async function changeAdminUserRole(id: string, level: StaffLevel, myId: string | null): Promise<Loaded<AdminUser>> {
  if (usesLocalAuth()) {
    const u = local(id);
    if (!u) return { ok: false, error: "사용자를 찾을 수 없어요." };
    if (id === myId && level !== "admin") return { ok: false, error: "내 관리자 권한은 내가 해제할 수 없어요." };
    u.role = level === "admin" ? "admin" : "user";
    u.staff = level;
    return { ok: true, data: { ...u } };
  }
  const r = await api<AdminUser>("PATCH", `/api/admin/users/${encodeURIComponent(id)}`, { role: level });
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "권한을 바꾸지 못했어요. 잠시 후 다시 해 주세요.");
}

/** 차단·활동정지 (#477, PUT /api/admin/users/:id/sanction). days null = 영구. */
export async function sanctionAdminUser(id: string, kind: SanctionKind, days: number | null, reason: string): Promise<Loaded<AdminUser>> {
  if (usesLocalAuth()) {
    const u = local(id);
    if (!u) return { ok: false, error: "사용자를 찾을 수 없어요." };
    u.sanction = { kind, reason, days, until: days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString() };
    return { ok: true, data: { ...u } };
  }
  const r = await api<AdminUser>("PUT", `/api/admin/users/${encodeURIComponent(id)}/sanction`, { kind, days, reason });
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, kind === "ban" ? "차단하지 못했어요." : "활동정지하지 못했어요.");
}

/** 해제 (#477, DELETE /api/admin/users/:id/sanction). */
export async function releaseAdminUser(id: string): Promise<Loaded<AdminUser>> {
  if (usesLocalAuth()) {
    const u = local(id);
    if (!u) return { ok: false, error: "사용자를 찾을 수 없어요." };
    u.sanction = null;
    return { ok: true, data: { ...u } };
  }
  const r = await api<AdminUser>("DELETE", `/api/admin/users/${encodeURIComponent(id)}/sanction`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "해제하지 못했어요. 잠시 후 다시 해 주세요.");
}

/** 계정 생성: 회원가입과 같은 칸·검사. 일반 사용자로 만들고, 운영자는 그대로 로그인해 있다. */
export async function createAdminUser(input: NewAccount): Promise<Loaded<AdminUser>> {
  if (usesLocalAuth()) {
    if (localUsers.some((u) => u.loginId === input.loginId)) return { ok: false, error: "이미 쓰고 있는 아이디예요.", fields: [{ path: "loginId", message: "이미 쓰고 있는 아이디예요." }] };
    if (localUsers.some((u) => u.email === input.email)) return { ok: false, error: "이미 가입한 이메일이에요.", fields: [{ path: "email", message: "이미 가입한 이메일이에요." }] };
    const user: AdminUser = { id: `local-${Date.now()}`, loginId: input.loginId, nickname: input.nickname, email: input.email, role: "user", staff: "user", sanction: null, createdAt: new Date().toISOString() };
    localUsers.push(user);
    return { ok: true, data: user };
  }
  const r = await api<AdminUser>("POST", "/api/admin/users", input);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "계정을 만들지 못했어요.");
}

/** 쪽지 보내기: 고른 사용자들에게 같은 제목·내용으로. */
export async function sendNote(title: string, body: string, userIds: string[]): Promise<Loaded<OperatorNote>> {
  if (usesLocalAuth()) {
    const note = { id: `note-${Date.now()}`, title, body, senderName: "운영자", recipientCount: userIds.length, createdAt: new Date().toISOString(), userIds };
    localNotes.unshift(note);
    return { ok: true, data: note };
  }
  const r = await api<OperatorNote>("POST", "/api/admin/notes", { title, body, userIds });
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "쪽지를 보내지 못했어요. 잠시 후 다시 해 주세요.");
}

/** 한 사용자가 받은 쪽지(새 것부터 50개). */
export async function loadUserNotes(userId: string): Promise<Loaded<OperatorNote[]>> {
  if (usesLocalAuth()) {
    return { ok: true, data: localNotes.filter((n) => n.userIds.includes(userId)).map(({ userIds: _ids, ...n }) => ({ ...n, readAt: localRead.has(`${n.id}|${userId}`) ? n.createdAt : null })) };
  }
  const r = await api<OperatorNote[]>("GET", `/api/admin/notes?userId=${encodeURIComponent(userId)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : failed(r, "쪽지 이력을 불러오지 못했어요.");
}
