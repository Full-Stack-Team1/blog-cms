// 블로그 관리 설정 (button_action.md 8-13, 8-15): GET /api/blog/settings once per screen, PATCH or PUT with If-Match on [변경사항 저장].
// Every save shares the one settings revision, so whichever screen saves last moves it on.
import { useEffect } from "react";
import { api } from "./api";
import { usesLocalAuth } from "./local-auth";
import { setDisplayTimeZone } from "./blog-view";
import { setStartFont } from "./post-editor-config";

export type SidebarSetting = {
  posts: number; postLength: number; comments: number; commentLength: number; notices: number; noticeLength: number;
  archiveMonths: number; linkLength: number; tags: number; tagOrder: string;
};
export type BlogLink = { url: string; name: string };
/** 댓글 설정 (#329): spam to the trash, and who may comment (public · neighbor · mutual · none). */
export type CommentAudience = "public" | "neighbor" | "mutual" | "none";
/** guestbookAudience = who may write in my 방명록 (none = 방명록 비허용, 2026-12-11). */
export type CommentSettings = { spamToTrash: boolean; commentAudience: CommentAudience; guestbookAudience: CommentAudience };

export type BlogSettings = {
  sidebarModules: string[];
  sidebar: SidebarSetting;
  menu: string[];
  links: BlogLink[];
  plugins: Record<string, { on: boolean }>;
  mobile: { autoLink: string };
  contents: { defaultState: string; paragraphSpace: string; ccl: string };
  font: { font: string; size: string };
  share: { rightClick: string; source: string; ccl: string };
  timezone: string;
  category: { nameLength: number; showCount: boolean; showNew: boolean; newDays: number };
  comments: CommentSettings;
  /** 피드에서 숨긴 글·블로그 (유저 시나리오 C8, PUT /api/blog/feed-hidden). 한 번도 숨긴 적 없으면 없음. */
  feedHidden?: { posts: string[]; blogs: string[] };
};

/** The sections PATCH /api/blog/settings takes; each may be partial. */
export type SettingsPatch = Partial<{
  sidebar: Partial<SidebarSetting>;
  mobile: Partial<BlogSettings["mobile"]>;
  contents: Partial<BlogSettings["contents"]>;
  font: Partial<BlogSettings["font"]>;
  share: Partial<BlogSettings["share"]>;
  timezone: string;
  category: Partial<BlogSettings["category"]>;
  comments: Partial<CommentSettings>;
  featured: string[];
}>;

/** The lists saved with PUT: 사이드바 모듈, 메뉴, 나의 링크, one plugin. */
export type SettingsPut =
  | { path: "/api/blog/sidebar"; body: { modules: string[] } }
  | { path: "/api/blog/menu"; body: { items: string[] } }
  | { path: "/api/blog/links"; body: { items: BlogLink[] } }
  | { path: `/api/blog/plugins/${string}`; body: { on: boolean } }
  | { path: "/api/blog/feed-hidden"; body: { posts: string[]; blogs: string[] } };

/** The settings revision this tab last saw; null until a GET or save told us. */
let revision: number | null = null;

/** The saved settings fill the screen once (server mode only); the stand-in values stay in vite dev. */
export function useBlogSettings(fill: (s: BlogSettings) => void) {
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void api<BlogSettings>("GET", "/api/blog/settings").then((r) => {
      if (!live || !r.ok) return;
      revision = r.revision ?? 1;
      fill(r.data);
    });
    return () => { live = false; };
    // fill only sets this screen's state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

async function send(method: "PATCH" | "PUT", path: string, body: unknown): Promise<string | null> {
  // The screen's first GET may have failed (busy server); read the revision now rather than guess and get 409.
  if (revision === null) {
    const cur = await api("GET", "/api/blog/settings");
    if (!cur.ok) return cur.error ?? "설정을 불러오지 못했어요.";
    revision = cur.revision ?? 1;
  }
  const r = await api(method, path, body, { "If-Match": String(revision) });
  // A wrong value: the field's own sentence ("1 이상으로 입력해 주세요.") says more than "입력값을 확인해 주세요.".
  if (!r.ok) return r.fields[0]?.message ?? r.error ?? "저장하지 못했어요.";
  revision = r.revision ?? (revision ?? 1) + 1;
  sidebarRead = null;
  return null;
}

let sidebarRead: Promise<SidebarSetting | null> | null = null;
/** My 사이드바 설정 (태그 개수·순서) for the blog sidebar, read once and again after a save. */
export function mySidebarSetting(): Promise<SidebarSetting | null> {
  sidebarRead ??= api<BlogSettings>("GET", "/api/blog/settings").then((r) => (r.ok ? r.data.sidebar : null));
  return sidebarRead;
}

/** [변경사항 저장]: only the part this screen shows. Returns the server's sentence on failure; vite dev saves nothing. */
export async function saveBlogSettings(patch: SettingsPatch): Promise<string | null> {
  if (usesLocalAuth()) return null;
  return send("PATCH", "/api/blog/settings", patch);
}

export const SAVED = "저장했어요.";

/** After a save: the server's sentence on failure, otherwise `done` (the button turns off) and SAVED. */
const settle = (done: () => void, say: (text: string) => void) => (err: string | null) => {
  if (err) { say(err); return; }
  done();
  say(SAVED);
};

/** Save, then `done`; vite dev has no server, so it is done at once. */
export function saveSettingsThen(patch: SettingsPatch, done: () => void, say: (text: string) => void) {
  if (usesLocalAuth()) { done(); return; }
  // 표시 시간·기본 서체 take effect right away on my screens (유저 시나리오 B 블로그 설정·서체 문제).
  const apply = () => { applyMySettings(patch); done(); };
  void saveBlogSettings(patch).then(settle(apply, say));
}

/** 표시 시간 (all dates and times I see) and 기본 서체 (a new post's starting font and size) from my saved settings. */
export function applyMySettings(s: { timezone?: string; font?: Partial<BlogSettings["font"]> }) {
  if (s.timezone) setDisplayTimeZone(s.timezone);
  if (s.font) setStartFont(s.font.font ?? "", s.font.size ?? "");
}

/** Read once when signing in (GET /api/blog/settings), so those two apply from the first screen. */
export async function loadMySettings(): Promise<void> {
  if (usesLocalAuth()) return;
  const r = await api<BlogSettings>("GET", "/api/blog/settings");
  if (!r.ok) return;
  applyMySettings(r.data);
  revision = r.revision ?? revision;
  feedHidden = { posts: [...(r.data.feedHidden?.posts ?? [])], blogs: [...(r.data.feedHidden?.blogs ?? [])] };
}

/** 피드 숨기기 (유저 시나리오 C8): 계정에 저장된 숨긴 글·블로그. 화면 키는 글 id, 블로그는 "blog:<id>". */
let feedHidden: { posts: string[]; blogs: string[] } = { posts: [], blogs: [] };
const BLOG_KEY = "blog:";
const SERVER_ID = /^[0-9a-f-]{36}$/;
export function feedHiddenKeys(): string[] {
  return [...feedHidden.posts, ...feedHidden.blogs.map((id) => BLOG_KEY + id)];
}

/** 하나를 더 숨기고 저장한다(최근 것부터 500개). 예시 글·블로그는 저장하지 않는다. 실패하면 서버 문구. */
export async function saveFeedHidden(key: string): Promise<string | null> {
  if (usesLocalAuth()) return null;
  const blog = key.startsWith(BLOG_KEY);
  const id = blog ? key.slice(BLOG_KEY.length) : key;
  if (!SERVER_ID.test(id)) return null;
  const list = blog ? feedHidden.blogs : feedHidden.posts;
  if (list.includes(id)) return null;
  const next = { posts: [...feedHidden.posts], blogs: [...feedHidden.blogs] };
  (blog ? next.blogs : next.posts).unshift(id);
  next.posts = next.posts.slice(0, 500);
  next.blogs = next.blogs.slice(0, 500);
  let err = await send("PUT", "/api/blog/feed-hidden", next);
  // 다른 화면이 먼저 설정을 저장했으면(409) 최신 revision으로 한 번 더.
  if (err) { revision = null; err = await send("PUT", "/api/blog/feed-hidden", next); }
  if (!err) feedHidden = next;
  return err ? "숨긴 것을 저장하지 못했어요. 새로고침하면 다시 보일 수 있어요." : null;
}

/** Same as saveSettingsThen for a list saved with PUT. */
export function putSettingsThen(put: SettingsPut, done: () => void, say: (text: string) => void) {
  if (usesLocalAuth()) { done(); return; }
  // 사이드바·메뉴·나의 링크는 블로그 사이드바가 그리므로 (유저 시나리오 C15) 저장되면 내 프로필을 다시 읽는다.
  const after = () => { done(); void import("./server-data").then((m) => m.reloadMyProfile()); };
  void send("PUT", put.path, put.body).then(settle(after, say));
}
