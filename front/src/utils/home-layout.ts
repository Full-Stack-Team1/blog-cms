// 블로그 홈 배치·주제 숨기기 (#433, button_action.md 8-10·10-6, 서버 api/home-layout.ts).
// 블로그 홈 영역(핫토픽 띠·인기글·이웃새글·FOCUS)의 순서·보이기와 운영자가 숨긴 주제. 처음 쓰는 화면이 한 번 읽어 오고(GET /api/home/layout),
// 운영자가 저장하면(PUT /api/admin/home-layout) 이 탭의 화면이 바로 바뀐다. 로컬 로그인 모드(서버 없음)는 기본값으로 시작해 이 탭에서만 기억한다.
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";
import { TOPICS } from "@/utils/post-editor-config";

export type HomeSectionKey = "hot" | "popular" | "neighbor" | "focus";
export type HomeSection = { key: HomeSectionKey; visible: boolean };
/** 서버 HomeLayout과 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type HomeLayout = { sections: HomeSection[]; hiddenTopics: string[] };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export const SECTION_LABELS: Record<HomeSectionKey, string> = { hot: "핫토픽 띠(오늘의 블로그 포함)", popular: "인기글", neighbor: "이웃새글", focus: "FOCUS" };
export const DEFAULT_LAYOUT: HomeLayout = {
  sections: (["hot", "popular", "neighbor", "focus"] as const).map((key) => ({ key, visible: true })),
  hiddenTopics: [],
};

let layout: HomeLayout = DEFAULT_LAYOUT;
let started = false;
const listeners = new Set<() => void>();
const set = (next: HomeLayout) => {
  layout = next;
  listeners.forEach((l) => l());
};

/** 화면이 처음 쓸 때 한 번 서버에서 읽는다. 실패하면 기본 배치 그대로. */
function start() {
  if (started || usesLocalAuth()) return;
  started = true;
  void api<HomeLayout>("GET", "/api/home/layout").then((r) => {
    if (r.ok && r.data) set(r.data);
  });
}

/** 지금 배치. 처음 부르는 화면이 서버에서 읽어 온다. */
export function useHomeLayout(): HomeLayout {
  useEffect(start, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => layout);
}

/** 숨긴 주제를 뺀 주제 목록(열 모양 그대로). */
export const shownTopicColumns = (l: HomeLayout) => TOPICS.map((col) => col.filter((t) => !l.hiddenTopics.includes(t)));

// ---- 운영자 ----
export async function loadAdminHomeLayout(): Promise<Loaded<HomeLayout>> {
  if (usesLocalAuth()) return { ok: true, data: layout };
  const r = await api<HomeLayout>("GET", "/api/admin/home-layout");
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "블로그 홈 배치를 불러오지 못했어요." };
}

export async function saveHomeLayout(next: HomeLayout): Promise<Loaded<HomeLayout>> {
  if (usesLocalAuth()) {
    set(next);
    return { ok: true, data: next };
  }
  const r = await api<HomeLayout>("PUT", "/api/admin/home-layout", next);
  if (!r.ok || !r.data) return { ok: false, error: r.fields[0]?.message ?? r.error ?? "저장하지 못했어요." };
  set(r.data);
  return { ok: true, data: r.data };
}
