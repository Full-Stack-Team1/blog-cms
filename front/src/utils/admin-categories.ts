// 운영자 카테고리 관리 (button_action.md 10-15, 서버 api/categories.ts의 AdminCategories). 로컬 로그인 모드는 더미 몇 개를 쓴다.
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";

export type AdminCategory = { name: string; blogCount: number; postCount: number; createdByName: string | null; createdAt: string };
export type AdminCategoryRemoval = { id: string; name: string; reason: string; postCount: number; removedByName: string | null; removedAt: string };
export type AdminCategories = { items: AdminCategory[]; removals: AdminCategoryRemoval[] };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

/** 고르는 삭제 사유. 기타는 직접 적는다. */
export const REMOVAL_REASONS = ["중복", "도배", "불건전", "광고·홍보", "의미 없는 이름"] as const;
export const OTHER_REASON = "기타";
export const REMOVAL_REASON_MAX = 100;
const NEW_MS = 7 * 24 * 60 * 60 * 1000;
/** "새로 추가" for a week. */
export const isNewCategory = (c: Pick<AdminCategory, "createdAt">, now = Date.now()) => now - Date.parse(c.createdAt) < NEW_MS;

const LOCAL: AdminCategories = {
  items: [
    { name: "양식", blogCount: 2, postCount: 3, createdByName: "산책자", createdAt: new Date().toISOString() },
    { name: "여행", blogCount: 5, postCount: 12, createdByName: "나", createdAt: "2026-12-01T00:00:00.000Z" },
  ],
  removals: [],
};

export async function loadAdminCategories(): Promise<Loaded<AdminCategories>> {
  if (usesLocalAuth()) return { ok: true, data: { items: [...LOCAL.items], removals: [...LOCAL.removals] } };
  const r = await api<AdminCategories>("GET", "/api/admin/categories");
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "카테고리를 불러오지 못했어요." };
}

/** Deletes the name from every blog; its posts become 카테고리 없음. Answers how many. */
export async function deleteCategory(name: string, reason: string): Promise<Loaded<{ postCount: number }>> {
  if (usesLocalAuth()) {
    const gone = LOCAL.items.find((c) => c.name === name);
    LOCAL.items = LOCAL.items.filter((c) => c !== gone);
    LOCAL.removals.unshift({ id: crypto.randomUUID(), name, reason, postCount: gone?.postCount ?? 0, removedByName: "운영자", removedAt: new Date().toISOString() });
    return { ok: true, data: { postCount: gone?.postCount ?? 0 } };
  }
  const r = await api<{ postCount: number }>("POST", "/api/admin/categories/delete", { name, reason });
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.fields[0]?.message ?? r.error ?? "지우지 못했어요." };
}
