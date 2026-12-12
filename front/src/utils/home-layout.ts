// 블로그 홈 배치·주제 목록 (#433·#434, button_action.md 8-10·10-6, 서버 api/home-layout.ts).
// 블로그 홈 영역(핫토픽 띠·인기글·이웃새글·FOCUS)의 순서·보이기와 글 주제 목록(묶음·숨김). 처음 쓰는 화면이 한 번 읽어 오고(GET /api/home/layout),
// 운영자가 저장하면(PUT /api/admin/home-layout) 이 탭의 화면이 바로 바뀐다. 로컬 로그인 모드(서버 없음)는 기본값으로 시작해 이 탭에서만 기억한다.
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";
import { TOPICS } from "@/utils/post-editor-config";

export type HomeSectionKey = "hot" | "popular" | "neighbor" | "focus";
export type HomeSection = { key: HomeSectionKey; visible: boolean };
export type TopicGroup = 1 | 2 | 3 | 4;
export type BlogTopic = { name: string; group: TopicGroup; hidden: boolean };
/** 서버 HomeLayout과 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type HomeLayout = { sections: HomeSection[]; topics: BlogTopic[] };
/** 저장할 주제: was는 바꾸기 전 이름(새 주제는 null). */
export type PutTopic = BlogTopic & { was: string | null };
type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

export const SECTION_LABELS: Record<HomeSectionKey, string> = { hot: "핫토픽 띠(오늘의 블로그 포함)", popular: "인기글", neighbor: "이웃새글", focus: "FOCUS" };
/** 주제 묶음 이름(글쓰기 주제 고르기·주제별 보기의 열). */
export const TOPIC_GROUP_LABELS: Record<TopicGroup, string> = { 1: "문화·예술", 2: "생활", 3: "취미·여가", 4: "지식·동향" };
export const TOPIC_GROUPS = [1, 2, 3, 4] as const;
export const TOPICS_MAX = 60;
export const TOPIC_NAME_MAX = 30;
export const DEFAULT_LAYOUT: HomeLayout = {
  sections: (["hot", "popular", "neighbor", "focus"] as const).map((key) => ({ key, visible: true })),
  topics: TOPICS.flatMap((col, c) => col.map((name) => ({ name, group: (c + 1) as TopicGroup, hidden: false }))),
};

let layout: HomeLayout = DEFAULT_LAYOUT;
let started = false;
const listeners = new Set<() => void>();
const set = (next: HomeLayout) => {
  layout = next;
  listeners.forEach((l) => l());
};

let loading: Promise<void> | null = null;
/**
 * 서버 배치를 한 번 읽는다. 실패하면 기본 배치 그대로. 블로그 홈은 그리기 전에 이것을 기다린다(server-data의 loadSession·
 * loadGuestHome): 기본 순서로 그렸다가 서버 순서로 바뀌면 칸이 자리를 옮기며 화면이 흔들린다(Lighthouse CLS, #456).
 */
export function loadHomeLayout(): Promise<void> {
  if (usesLocalAuth()) return Promise.resolve();
  started = true;
  loading ??= api<HomeLayout>("GET", "/api/home/layout").then((r) => {
    if (r.ok && r.data) set(r.data);
  });
  return loading;
}

/** 화면이 처음 쓸 때 한 번 서버에서 읽는다(아직 안 읽었으면). */
function start() {
  if (started || usesLocalAuth()) return;
  void loadHomeLayout();
}

/** 지금 배치. 처음 부르는 화면이 서버에서 읽어 온다. */
export function useHomeLayout(): HomeLayout {
  useEffect(start, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => layout);
}

/** 숨긴 주제를 뺀 주제 목록, 묶음(열) 넷. */
export const shownTopicColumns = (l: HomeLayout) => TOPIC_GROUPS.map((g) => l.topics.filter((t) => t.group === g && !t.hidden).map((t) => t.name));

// ---- 운영자 ----
export async function loadAdminHomeLayout(): Promise<Loaded<HomeLayout>> {
  if (usesLocalAuth()) return { ok: true, data: layout };
  const r = await api<HomeLayout>("GET", "/api/admin/home-layout");
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "블로그 홈 배치를 불러오지 못했어요." };
}

export async function saveHomeLayout(next: { sections: HomeSection[]; topics: PutTopic[] }): Promise<Loaded<HomeLayout>> {
  if (usesLocalAuth()) {
    const saved: HomeLayout = { sections: next.sections, topics: next.topics.map(({ name, group, hidden }) => ({ name: name.trim(), group, hidden })) };
    set(saved);
    return { ok: true, data: saved };
  }
  const r = await api<HomeLayout>("PUT", "/api/admin/home-layout", next);
  if (!r.ok || !r.data) return { ok: false, error: r.fields[0]?.message ?? r.error ?? "저장하지 못했어요." };
  set(r.data);
  return { ok: true, data: r.data };
}
