// 이달의 블로그 운영자 선정 (#430, button_action.md 10-2, 서버 api/admin-monthly.ts).
// 서버 모드는 GET·PUT /api/admin/monthly-blogs. 로컬 로그인 모드(vite dev, 서버 없음)는 더미 사용자로 같은 화면을 쓰고,
// 저장은 이 탭이 열려 있는 동안만 기억한다. 계정 검색은 사용자 관리와 같은 loadAdminUsers(utils/admin-users.ts).
import { api } from "@/utils/api";
import { USERS } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";

/** 서버 AdminMonthlyPick·AdminMonthlyPicks와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type MonthlyPick = { userId: string; nickname: string | null; loginId: string | null; blogTitle: string | null; postCount: number };
export type MonthlyPicks = { month: string; picks: MonthlyPick[]; max: number };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

/** 서버 home-schema.ts MONTHLY_MAX와 같은 수. */
export const MONTHLY_PICK_MAX = 8;
const KST_MS = 9 * 60 * 60 * 1000;

/** 이번 달(한국 시각) 'YYYY-MM'. */
export const thisMonthKst = (now = Date.now()) => new Date(now + KST_MS).toISOString().slice(0, 7);

/** 줄에 쓸 이름: 블로그 이름, 없으면 "<닉네임>님의 블로그". */
export const pickBlogName = (p: MonthlyPick) => p.blogTitle ?? `${p.nickname ?? p.loginId ?? "알 수 없는 회원"}님의 블로그`;

// ---- 로컬 로그인 모드 ----
const localSaved = new Map<string, string[]>();
const localPick = (id: string): MonthlyPick => {
  const u = USERS[id];
  return { userId: id, nickname: u?.name ?? null, loginId: id, blogTitle: u?.blogTitle ?? null, postCount: 0 };
};

export async function loadMonthlyPicks(month: string): Promise<Loaded<MonthlyPicks>> {
  if (usesLocalAuth()) return { ok: true, data: { month, picks: (localSaved.get(month) ?? []).map(localPick), max: MONTHLY_PICK_MAX } };
  const r = await api<MonthlyPicks>("GET", `/api/admin/monthly-blogs?month=${encodeURIComponent(month)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "이달의 블로그를 불러오지 못했어요." };
}

/** 그 달 선정을 통째로 바꾼다. 빈 목록은 선정 해제(자동으로 돌아감). */
export async function saveMonthlyPicks(month: string, userIds: string[]): Promise<Loaded<MonthlyPicks>> {
  if (usesLocalAuth()) {
    localSaved.set(month, [...userIds]);
    return loadMonthlyPicks(month);
  }
  const r = await api<MonthlyPicks>("PUT", "/api/admin/monthly-blogs", { month, userIds });
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.fields[0]?.message ?? r.error ?? "저장하지 못했어요." };
}
