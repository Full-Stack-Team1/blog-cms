// The signed-in account, my posts and their comments from the server (button_action.md 8절 서버 연결).
// The blog screens still read the shapes in dummy/blog.ts, so the server's answers are put into those same lists:
// my dummy posts are replaced by my real posts, and comments of real posts come from the server. Screens that are not
// connected yet (피드·이웃·통계 …) keep their dummy data. `useServerData()` re-renders a screen when this data changes.
import { useSyncExternalStore } from "react";
import { CATEGORIES, COMMENTS, DAILY_VIEWS, DEFAULT_AVATAR, DAILY_VISITORS, FEATURED, FOCUS, HOT_TOPICS, INFLOW_CHANNELS, INFLOW_KEYWORDS, ME, MONTHLY_BLOGS, MY_NEIGHBORS, NEIGHBOR_GROUPS, NEIGHBORS_OF_ME, NOTICES, POSTS, setToday, USERS, VISIT_SPLIT, type BlogComment, type BlogNotice, type BlogPost, type Neighbor, type NeighborGroup, type PostFile } from "@/dummy/blog";
import { INFLOW_DETAIL, REFERRERS } from "@/dummy/blog-manage";
import { api, askAhead, type ApiResult } from "@/utils/api";
import type { JSONContent } from "@tiptap/core";
import type { PhotoSizes } from "@/utils/rich-doc";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadHomeIssue } from "@/utils/issues";
import { loadHomeLayout } from "@/utils/home-layout";
import { NO_CATEGORY, type PublishOptions } from "@/hooks/use-post-editor";
import { postIdOfKey, rememberSlug } from "@/utils/blog-routes";
import { loadMySettings } from "@/utils/blog-settings";
import { kindBody } from "@/utils/drafts";

export type SignedIn = { id: string; email: string; loginId: string | null; nickname: string | null; role: "user" | "admin"; staff?: "admin" | "manager" | "user"; theme: "light" | "dark" };
type Node = { type: string; text?: string; attrs?: { src?: string; name?: string; size?: number }; content?: Node[] };
type ServerPost = { id: string; authorId: string; title: string; doc: Node; visibility: string; tags: string[]; publishedAt: string; categoryId?: string | null; slug?: string | null; options?: Partial<PublishOptions>; isNotice?: boolean; categoryNotice?: CategoryNotice; photoSizes?: PhotoSizes };
/** 운영자가 지운 카테고리 안내: the server sends it to the author until [확인]. */
export type CategoryNotice = { name: string; reason: string };
type ProtectedPostPreview = { id: string; authorId: string; title: string; visibility: "protected"; protected: true; publishedAt: string };
type ListItem = { id: string; title: string; excerpt: string; visibility: string; publishedAt: string; categoryId?: string | null; slug?: string | null; coverPhotoId?: string | null };
/** The 대표 사진 of a blog list row, for its thumbnail. */
const coverOf = (item: ListItem) => (item.coverPhotoId ? `/api/media/${item.coverPhotoId}` : null);
type ServerComment = { id: string; postId: string; parentId: string | null; author: { id: string; nickname: string | null } | null; text: string; createdAt: string; deleted: boolean; likeCount?: number; liked?: boolean; replies?: ServerComment[] };

/** Real ids are UUIDs; the dummy posts have short ids like "p1". */
export const isServerId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(id);
const CATEGORY = "게시판";

let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version += 1; listeners.forEach((l) => l()); };
export function useServerData(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version);
}

let me: SignedIn | null = null;
export const signedIn = () => me;
/**
 * Signed out on the blog home (/blog, #417): the home draws public posts and every other button leads to 로그인.
 * Never in vite dev with the dummy account.
 */
export const isGuest = () => !usesLocalAuth() && me === null;
let guestLoading: Promise<void> | null = null;
/**
 * What the home shows signed out: 새 글 (GET /api/feed, open to everyone), 핫토픽·이달의 블로그, and the 한 줄 소식. Once per visit.
 * app.tsx draws the home only after this, so nothing appears late and pushes the page down (Lighthouse CLS, #456).
 */
export function loadGuestHome(): Promise<void> {
  guestLoading ??= Promise.all([loadFeedAndHome(), loadHomeIssue(), loadHomeLayout()]).then(() => undefined);
  return guestLoading;
}
/**
 * Signed out, the home is drawn as soon as /api/me says 401 (app.tsx), before loadGuestHome has the server's lists.
 * Empty the stand-in posts and home lists first so the made-up 핫토픽·이달의 블로그·FOCUS never show meanwhile (#448);
 * an empty section is left out until the server's answer fills it. Once only: /api/me is asked again on later visits
 * to the home, and by then these lists hold the server's answer (loadGuestHome runs once per visit).
 */
let standInsDropped = false;
function dropStandIns() {
  if (standInsDropped) return;
  standInsDropped = true;
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (!isServerId(POSTS[i].id)) POSTS.splice(i, 1);
  autoHot = [];
  for (const list of [HOT_TOPICS, MONTHLY_BLOGS, FOCUS, FEATURED]) list.splice(0, list.length);
}
/**
 * Signed in to the server: my stand-in posts and numbers go before anything is read, so a failed read (429, network)
 * shows an empty blog instead of made-up posts and visit counts (유저 시나리오 B 사이드바 문제 2).
 */
function dropMyStandIns() {
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (POSTS[i].userId === ME && !isServerId(POSTS[i].id)) POSTS.splice(i, 1);
  for (const list of [DAILY_VIEWS, DAILY_VISITORS]) list.fill(0);
  for (const list of [INFLOW_CHANNELS, INFLOW_KEYWORDS]) list.splice(0, list.length);
  CATEGORIES[ME] = [];
}
/** Reads that the screen cannot do without are tried again a few times (429 when many pages open quickly). */
async function retrying<T extends { ok: boolean }>(read: () => Promise<T>, tries = 3): Promise<T> {
  let r = await read();
  for (let i = 1; i < tries && !r.ok; i += 1) {
    await new Promise((ok) => setTimeout(ok, 1500 * i));
    r = await read();
  }
  return r;
}
export const myName = () => me?.nickname ?? me?.loginId ?? "나";

/** A user other than me, so useUser() finds their name. */
export function knowUser(id: string, nickname: string | null) {
  if (id === me?.id || USERS[id]) return;
  const name = nickname ?? "알 수 없음";
  USERS[id] = { id, name, blogTitle: `${name}님의 블로그`, avatar: DEFAULT_AVATAR, intro: "" };
  askAvatar(id);
}

/** GET /api/avatars가 한 번에 받는 회원 수. */
const AVATAR_BATCH = 50;
const avatarsToAsk = new Set<string>();
let avatarsAsked: Promise<void> | null = null;
/**
 * 목록 응답(글 · 댓글 · 이웃 · 이달의 블로그)에는 작성자의 프로필 사진이 없다. 처음 보는 회원을 모았다가 한 번에 묻고
 * (GET /api/avatars), 사진을 올린 회원만 기본 그림을 바꾼다. 못 받으면 기본 그림 그대로다.
 */
function askAvatar(id: string) {
  if (usesLocalAuth() || !isServerId(id)) return;
  avatarsToAsk.add(id);
  avatarsAsked ??= Promise.resolve().then(async () => {
    const ids = [...avatarsToAsk];
    avatarsToAsk.clear();
    avatarsAsked = null;
    for (let i = 0; i < ids.length; i += AVATAR_BATCH) {
      const r = await api<{ items: { userId: string; image: string }[] }>("GET", `/api/avatars?ids=${ids.slice(i, i + AVATAR_BATCH).join(",")}`);
      if (!r.ok || !r.data?.items?.length) continue;
      for (const { userId, image } of r.data.items) if (USERS[userId]) USERS[userId] = { ...USERS[userId], avatar: mediaUrl(image), image: mediaUrl(image) };
      changed();
    }
  });
}
/** Server user id → the id the screens use (ME for me). */
export const screenUser = (id: string) => (id === me?.id ? ME : id);
/** The screens' id → the server's (ME is my real id). */
export const serverUser = (id: string) => (id === ME ? me?.id ?? ME : id);
/** Tells screens reading the dummy lists to draw again. */
export const touch = () => changed();

/** The body's photos (image nodes with src photo:<id>) as addresses the screen can show. */
export function photoUrls(doc: Node): string[] {
  const out: string[] = [];
  const visit = (n: Node) => { const src = n.attrs?.src; if (n.type === "image" && src?.startsWith("photo:")) out.push(`/api/media/${src.slice(6)}`); (n.content ?? []).forEach(visit); };
  visit(doc);
  return out;
}

/** The body's attached files (file nodes with src file:<id>), in order. */
export function fileList(doc: Node): PostFile[] {
  const out: PostFile[] = [];
  const visit = (n: Node) => {
    const src = n.attrs?.src;
    if (n.type === "file" && src?.startsWith("file:")) out.push({ id: src.slice(5), name: n.attrs?.name ?? "파일", size: n.attrs?.size ?? 0 });
    (n.content ?? []).forEach(visit);
  };
  visit(doc);
  return out;
}

/** Plain text of each top-level block: one paragraph each. */
function paragraphs(doc: Node): string[] {
  const text = (n: Node): string => n.text ?? (n.content ?? []).map(text).join("");
  return (doc.content ?? []).map(text).filter((t) => t.trim() !== "");
}

export function putPost(post: BlogPost) {
  const at = POSTS.findIndex((p) => p.id === post.id);
  if (at >= 0) POSTS[at] = post; else POSTS.unshift(post);
}
export const toPost = (id: string, userId: string, title: string, body: string[], visibility: string, at: string): BlogPost => ({
  id, userId, category: CATEGORY, title, body, photos: [], at, visibility: visibility === "private" ? "private" : "public", likes: 0, shares: 0, reads: 0,
});

/** The first load after sign-in; later screens (블로그 ↔ 글쓰기) reuse it instead of asking again (rate limit 120/min). */
let loading: Promise<boolean> | null = null;
/** After 로그인·회원가입 the next screen loads the new account afresh. */
export function forgetSession() { me = null; loading = null; guestLoading = null; }

/**
 * GET /api/me, then everything the server already has. false only when signed out (401); a busy server (429) or a
 * dropped network keeps the screen and tries again shortly instead of sending a signed-in person to 로그인.
 */
export function loadSession(): Promise<boolean> {
  if (me && loading) return loading;
  loading = (async () => {
    for (let tries = 0; ; tries += 1) {
      const asking = api<SignedIn>("GET", "/api/me");
      // The home needs these whoever is looking, so they leave right behind /api/me (#611).
      if (tries === 0 && typeof window !== "undefined" && AT_HOME.test(window.location.pathname)) askAhead(HOME_LISTS);
      const r = await asking;
      if (r.ok) { me = r.data; break; }
      // 403 = 차단 (#477): 서버가 쿠키를 지웠고 안내 창이 떴다. 다시 묻지 않고 로그아웃 상태로.
      if (r.status === 401 || r.status === 403 || tries >= 5) { me = null; loading = null; dropStandIns(); changed(); return false; }
      await new Promise((ok) => setTimeout(ok, 2000 * (tries + 1)));
    }
    USERS[ME] = { ...USERS[ME], name: myName(), blogTitle: `${myName()}님의 블로그` };
    dropMyStandIns();
    // Everything the server already has; the rest of the screens keep their stand-in data (button_action.md 8절).
    await Promise.all([loadCategories(me.id), loadProfile(me.id)]);
    await Promise.all([loadMyPosts(), loadFeedAndHome(), loadNeighbors(), loadNotices(), loadStats(), loadBookmarks(), loadHomeIssue(), loadHomeLayout(), loadMySettings()]);
    changed();
    return true;
  })();
  return loading;
}

/** A blog's list comes 20 at a time with nextCursor; read on up to LIST_PAGES pages so posts past the 20th show too. */
const LIST_PAGES = 10;
async function blogList(userId: string, query = ""): Promise<{ ok: true; data: ListItem[] } | { ok: false }> {
  const out: ListItem[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < LIST_PAGES; page += 1) {
    const params = new URLSearchParams(query);
    if (cursor) params.set("cursor", cursor);
    const qs = params.toString();
    const r = await api<ListItem[]>("GET", `/api/blogs/${encodeURIComponent(userId)}/posts${qs ? `?${qs}` : ""}`);
    if (!r.ok) return page === 0 ? { ok: false } : { ok: true, data: out };
    out.push(...r.data);
    for (const item of r.data) rememberSlug(item.id, item.slug);
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  return { ok: true, data: out };
}

/** My blog: my dummy posts go, my real posts (newest first) take their place. */
export async function loadMyPosts(): Promise<void> {
  if (!me) return;
  const id = me.id;
  const r = await retrying(() => blogList(id));
  if (!r.ok) return;
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (POSTS[i].userId === ME && !isServerId(POSTS[i].id)) POSTS.splice(i, 1);
  for (const item of [...r.data].reverse()) {
    const known = POSTS.find((p) => p.id === item.id);
    const cover = coverOf(item);
    putPost({ ...toPost(item.id, ME, item.title, known?.body.length ? known.body : [item.excerpt], item.visibility, item.publishedAt), category: categoryName(item.categoryId), photos: known?.photos.length ? known.photos : cover ? [cover] : [], files: known?.files, tags: known?.tags });
  }
  await loadLikes(r.data.map((item) => item.id));
  changed();
}

/**
 * The post id behind a /blog/p/<slug> address (GET /api/post-slug/:key, #353). sitemap.xml and the shared links use the
 * slug (title + the first 8 characters of the id); null when no published post has it.
 */
export async function postIdOfSlug(key: string): Promise<string | null> {
  const r = await api<{ id: string; slug: string | null }>("GET", `/api/post-slug/${encodeURIComponent(key)}`);
  if (!r.ok) return null;
  rememberSlug(r.data.id, r.data.slug);
  return r.data.id;
}

/**
 * 보호 글 (#254) someone else opened: the server answers only the title until the password is given (POST /unlock).
 * The post screen shows these with a password box (screens/blog-post/components/protected-gate.tsx).
 */
export const PROTECTED = new Map<string, { title: string; authorId: string; publishedAt: string }>();

/** Whose blog a /blog/p/<slug or id> address belongs to; null until the post is read (or when there is none). */
export function postOwner(key: string): string | null {
  const id = postIdOfKey(key);
  return POSTS.find((p) => p.id === id)?.userId ?? PROTECTED.get(id)?.authorId ?? null;
}

/**
 * One post with its whole text (GET /api/posts/:id). false when it is missing or not readable, and also for a 보호 글 of
 * someone else, which goes into PROTECTED instead.
 */
export async function loadPost(id: string): Promise<boolean> {
  const r = await api<ServerPost | ProtectedPostPreview>("GET", `/api/posts/${encodeURIComponent(id)}`);
  if (!r.ok) return false;
  if ("protected" in r.data && r.data.protected) {
    const { title, authorId, publishedAt } = r.data;
    if (authorId !== me?.id) knowUser(authorId, null);
    PROTECTED.set(id, { title, authorId, publishedAt });
    // 전에 열어 둔 본문이 남아 있으면 지운다(다시 비밀번호를 묻게, A11).
    const at = POSTS.findIndex((p) => p.id === id);
    if (at >= 0) POSTS.splice(at, 1);
    changed();
    return false;
  }
  const post = r.data as ServerPost;
  if (post.categoryNotice) CATEGORY_NOTICES.set(id, post.categoryNotice); else CATEGORY_NOTICES.delete(id);
  putServerPost(post);
  await loadLikes([id]);
  changed();
  return true;
}

/** Posts of mine whose category an admin deleted, not confirmed yet. */
const CATEGORY_NOTICES = new Map<string, CategoryNotice>();
export const categoryNoticeOf = (id: string) => CATEGORY_NOTICES.get(id);
/** [확인]: closes at once. When the server misses it, the notice simply shows again next time. */
export function confirmCategoryNotice(id: string): void {
  if (!CATEGORY_NOTICES.delete(id)) return;
  changed();
  void api("DELETE", `/api/posts/${encodeURIComponent(id)}/category-notice`);
}

export type UnlockResult = { ok: true } | { ok: false; message: string };

/** 비밀번호로 연 남의 보호 글 (A11): 글 화면을 떠나면 본문을 지우고 다시 잠근다. */
const UNLOCKED = new Map<string, { title: string; authorId: string; publishedAt: string }>();

/**
 * 보호 글을 다시 잠근다 (A11, 정민성 시나리오 2026-12-11): 연 글을 화면 메모리에 두면 같은 화면에서 다시 열 때 비밀번호를 묻지
 * 않았다. 글 화면을 떠날 때 부른다. 연 적 없는 글이면 아무것도 안 한다.
 */
export function relockPost(id: string): void {
  const preview = UNLOCKED.get(id);
  if (!preview) return;
  UNLOCKED.delete(id);
  const at = POSTS.findIndex((p) => p.id === id);
  if (at >= 0) POSTS.splice(at, 1);
  PROTECTED.set(id, preview);
  changed();
}

/**
 * 보호 글 열기 (#254): POST /api/posts/:id/unlock with the password answers the whole post. A wrong password is 403,
 * too many tries 429 (10 a minute); the server remembers nothing, so opening the post again asks again.
 */
export async function unlockPost(id: string, password: string): Promise<UnlockResult> {
  const r = await api<ServerPost>("POST", `/api/posts/${encodeURIComponent(id)}/unlock`, { password });
  if (r.ok) {
    UNLOCKED.set(id, PROTECTED.get(id)!);
    PROTECTED.delete(id);
    putServerPost(r.data);
    await loadLikes([id]);
    changed();
    return { ok: true };
  }
  if (r.status === 403) return { ok: false, message: "비밀번호가 맞지 않아요." };
  if (r.status === 404) return { ok: false, message: "글이 없거나 더 이상 보호 글이 아니에요. 새로고침해 주세요." };
  return { ok: false, message: r.fields[0]?.message ?? r.error ?? "글을 열지 못했어요. 잠시 후 다시 시도해 주세요." };
}

function putServerPost(p: ServerPost) {
  rememberSlug(p.id, p.slug);
  if (p.authorId !== me?.id) knowUser(p.authorId, null);
  const post = toPost(p.id, screenUser(p.authorId), p.title, paragraphs(p.doc), p.visibility, p.publishedAt);
  post.photos = photoUrls(p.doc);
  post.files = fileList(p.doc);
  post.tags = p.tags;
  post.doc = p.doc;
  post.photoSizes = p.photoSizes;
  post.category = categoryName(p.categoryId);
  post.allowShare = p.options?.share !== false;
  post.allowExternal = p.options?.external !== false;
  post.isNotice = p.isNotice === true;
  putPost(post);
}

function toComment(c: ServerComment): BlogComment {
  if (c.author) knowUser(c.author.id, c.author.nickname);
  if (c.liked) COMMENT_LIKED.add(c.id); else COMMENT_LIKED.delete(c.id);
  return {
    // 지운 댓글은 서버가 author를 null로 준다: 이름·사진 없이 그린다(전에는 보는 사람 이름으로 보였음, 유저 시나리오 B 댓글 문제 2).
    id: c.id, postId: c.postId, userId: c.author ? screenUser(c.author.id) : "", text: c.deleted ? "삭제된 댓글이에요." : c.text,
    at: c.createdAt, likes: c.likeCount ?? 0, replies: (c.replies ?? []).map(toComment),
  };
}

/** Comments of a real post (GET /api/posts/:id/comments), replacing what the list had for it. */
export async function loadComments(postId: string): Promise<void> {
  const r = await api<ServerComment[]>("GET", `/api/posts/${encodeURIComponent(postId)}/comments`);
  if (!r.ok) return;
  for (let i = COMMENTS.length - 1; i >= 0; i -= 1) if (COMMENTS[i].postId === postId) COMMENTS.splice(i, 1);
  COMMENTS.push(...r.data.map(toComment));
  COMMENTS_READ.add(postId);
  changed();
}

/** POST /api/posts/:id/comments, then the list again. Returns the server's sentence when it fails. */
export async function addComment(postId: string, text: string, parentId: string | null = null): Promise<string | null> {
  const r = await api<ServerComment>("POST", `/api/posts/${encodeURIComponent(postId)}/comments`, { text, ...(parentId ? { parentId } : {}) });
  if (!r.ok) return r.error ?? "댓글을 남기지 못했어요.";
  await loadComments(postId);
  // 스팸 필터에 걸린 댓글은 바로 글 주인의 휴지통으로 가서 목록에 없다. 쓴 사람 화면에는 보통처럼 남긴다(서버가 201로 알려 주지 않는 것과
  // 같은 약속, 유저 시나리오 B 스팸 필터 문제 2). 다시 읽으면 사라진다.
  const mine = r.data;
  const all = COMMENTS.flatMap((c) => [c, ...c.replies]);
  if (mine?.id && !all.some((c) => c.id === mine.id)) {
    const made = toComment({ ...mine, replies: [] });
    const parent = parentId ? COMMENTS.find((c) => c.id === parentId) : undefined;
    if (parent) parent.replies.push(made); else COMMENTS.push(made);
    changed();
  }
  return null;
}

/** 발행: a draft first (POST /api/posts/drafts), then publish it. Returns the new post id, or the server's sentence. */
/** What 발행 and 수정 발행 send besides the title and body (PostEditBody in /api/posts.ts). */
/** publishAt schedules the draft instead (예약 발행, #328·#428): it stays a draft and the reply carries the schedule and new revision. */
export type PublishFields = { visibility: string; tags: string[]; categoryId: string | null; options: PublishOptions; topic: string | null; coverPhotoId?: string | null; password?: string; publishAt?: string | null; isNotice?: boolean; keepDefault?: boolean };
export type Publishing = { id: string; revision: number; publishAt: string | null };
export async function publishPost(title: string, doc: Node, fields: PublishFields, saved: { id: string; revision: number } | null = null): Promise<Publishing | { error: string }> {
  // A draft saved with [저장] is published itself; otherwise one is made now.
  let draft = saved;
  if (!draft) {
    const made = await api<{ id: string }>("POST", "/api/posts/drafts", { title, doc, ...kindBody() });
    if (!made.ok) return { error: made.error ?? "저장하지 못했어요." };
    draft = { id: made.data.id, revision: made.revision ?? 1 };
  }
  const done = await api<{ publishAt?: string | null }>("POST", `/api/posts/${draft.id}/publish`, { title, doc, ...fields }, { "If-Match": String(draft.revision) });
  if (!done.ok) return { error: done.error ?? "발행하지 못했어요." };
  const publishAt = done.data?.publishAt ?? null;
  // A scheduled post is still a draft: there is no post to read yet.
  if (!publishAt) await loadPost(draft.id);
  return { id: draft.id, revision: done.revision ?? draft.revision + 1, publishAt };
}

/** DELETE /api/session (always 200). */
export async function signOut(): Promise<void> {
  await api("DELETE", "/api/session");
  me = null;
  loading = null;
  changed();
}

// ---- 블로그 홈·이웃·알림·남의 블로그 (GET /api/feed, /api/neighbors, /api/notifications, /api/blogs/:id/posts) ----

type PublicUser = { id: string; nickname: string | null; loginId: string | null };
type FeedItem = { id: string; author: PublicUser; title: string; excerpt: string; coverUrl: string | null; publishedAt: string; slug?: string | null };
type NeighborItem = { userId: string; mutual: boolean; addedAt: string; groupId?: string | null };
type NoticeItem = { id: string; kind: BlogNotice["kind"]; actorId: string; postId: string | null; at: string; read: boolean };

/** A member's name when a list gave only the id (GET /api/users/:id). */
async function ensureUser(id: string): Promise<void> {
  if (id === me?.id || USERS[id]) return;
  const r = await api<PublicUser>("GET", `/api/users/${encodeURIComponent(id)}`);
  knowUser(id, r.ok ? r.data.nickname ?? r.data.loginId : null);
}

/** Puts a list post in POSTS without throwing away a whole body read before. */
function putListPost(id: string, userId: string, title: string, excerpt: string, visibility: string, at: string, cover: string | null = null) {
  const known = POSTS.find((p) => p.id === id);
  const post = toPost(id, userId, title, known?.body.length ? known.body : [excerpt], visibility, at);
  // A list knows less than what was read before: keep the category, photos and ♡·공유·조회 numbers already known
  // (a list card has no numbers; GET /api/post-counts filled them, #438).
  if (known) { post.category = known.category; post.photos = known.photos; post.files = known.files; post.tags = known.tags; post.likes = known.likes; post.shares = known.shares; post.reads = known.reads; }
  if (cover && !post.photos.length) post.photos = [cover];
  putPost(post);
}

const AT_HOME = /^\/(blog\/?)?$/;
const HOME_LISTS = ["/api/feed", "/api/home/hot-topics", "/api/home/monthly-blogs", "/api/home/picks", "/api/home/layout", "/api/issues?page=1"];
const askHome = () => Promise.all([
  api<ServerHotTopic[]>("GET", "/api/home/hot-topics"),
  api<ServerMonthlyBlog[]>("GET", "/api/home/monthly-blogs"),
  api<ServerHomePicks>("GET", "/api/home/picks"),
]);
// ── 핫토픽 · 이달의 블로그 (GET /api/home/hot-topics, /api/home/monthly-blogs; button_action.md 8-2·8-10·8-11) ──
interface ServerHotTopic { topic: string; posts: { id: string; title: string; excerpt: string; photo: string | null; author: FeedItem["author"]; publishedAt: string }[] }
/** The post on the cover of a 이달의 블로그 book. */
export interface MonthlyCover { id: string; title: string; excerpt: string; photo: string | null }
interface ServerMonthlyBlog { userId: string; nickname: string | null; loginId: string | null; blogTitle: string | null; intro: string; postCount: number; monthPosts: number; photos: { postId: string; url: string }[]; topPost?: MonthlyCover | null }
/** What the server counted for each 이달의 블로그 (public posts in all, newest photos, the month's most popular post); the screens' id → it. */
export const MONTHLY_INFO: Record<string, { postCount: number; photos: { postId: string; url: string }[]; topPost: MonthlyCover | null }> = {};
/**
 * The home's 핫토픽 and 이달의 블로그 from the server, in place of the stand-ins (HOT_TOPICS, MONTHLY_BLOGS).
 * Runs after loadFeed, which clears the made-up posts; a failed answer keeps what the screens have.
 */
export async function loadHome(asked = askHome()): Promise<void> {
  const [hot, monthly, picks] = await asked;
  const shown: string[] = [];
  if (hot.ok) {
    const topics = hot.data.map((t) => ({
      topic: t.topic,
      postIds: t.posts.map((p) => {
        knowUser(p.author.id, p.author.nickname ?? p.author.loginId);
        putListPost(p.id, screenUser(p.author.id), p.title, p.excerpt, "public", p.publishedAt, p.photo);
        return p.id;
      }),
    }));
    autoHot = topics;
    HOT_TOPICS.splice(0, HOT_TOPICS.length, ...pickedHot, ...autoHot);
    shown.push(...topics.flatMap((t) => t.postIds));
  }
  if (picks.ok) shown.push(...applyHomePicks(picks.data, false));
  // The cards' ♡·💬 come from GET /api/post-counts, like the feed's; the home answers carry no numbers (#438).
  await loadLikes(shown);
  if (monthly.ok) {
    const ids = monthly.data.map((m) => {
      knowUser(m.userId, m.nickname ?? m.loginId);
      const id = screenUser(m.userId);
      if (id !== ME && USERS[id]) USERS[id] = { ...USERS[id], intro: m.intro, ...(m.blogTitle ? { blogTitle: m.blogTitle } : {}) };
      MONTHLY_INFO[id] = { postCount: m.postCount, photos: m.photos, topPost: m.topPost ?? null };
      return id;
    });
    MONTHLY_BLOGS.splice(0, MONTHLY_BLOGS.length, ...ids);
  }
  if (hot.ok || monthly.ok || picks.ok) changed();
}

// ── 운영자가 고른 글 (GET /api/home/picks, #434, button_action.md 8-10·10-8) ──
type ServerCard = ServerHotTopic["posts"][number];
export interface ServerHomePicks { featured: ServerCard[]; hot: { title: string; lead: string; posts: ServerCard[] }[]; focus: { title: string; lead: string; posts: ServerCard[] }[] }
/** 글 id로 고른 것(로컬 로그인 모드의 운영자 저장, 서버 답을 바꾼 것). */
export interface HomePickIds { featured: string[]; hot: { title: string; postIds: string[] }[]; focus: { title: string; lead: string; postIds: string[] }[] }
/** 자동 핫토픽(GET /api/home/hot-topics)과 운영자 핫토픽 묶음. HOT_TOPICS는 묶음이 먼저다. */
let autoHot: { topic: string; postIds: string[] }[] = HOT_TOPICS.slice();
let pickedHot: { topic: string; postIds: string[] }[] = [];

/** 고른 글을 화면 목록(FEATURED·HOT_TOPICS·FOCUS)에 넣는다. 로컬 로그인 모드는 처음 더미 그대로이다가 운영자가 저장하면 바뀐다. */
export function setHomePicks(p: HomePickIds, redraw = true) {
  FEATURED.splice(0, FEATURED.length, ...p.featured);
  pickedHot = p.hot.map((c) => ({ topic: c.title, postIds: c.postIds }));
  HOT_TOPICS.splice(0, HOT_TOPICS.length, ...pickedHot, ...autoHot);
  FOCUS.splice(0, FOCUS.length, ...p.focus);
  if (redraw) changed();
}

/**
 * 서버가 준 고른 글: 글은 POSTS에 넣고 id로 바꿔 setHomePicks. 넣은 글 id를 돌려준다.
 * redraw면(운영자가 저장한 뒤) 카드의 ♡·💬 숫자도 GET /api/post-counts로 받아 다시 그린다(#438). loadHome은 직접 받는다.
 */
export function applyHomePicks(p: ServerHomePicks, redraw = true): string[] {
  const all: string[] = [];
  const ids = (posts: ServerCard[]) => posts.map((c) => {
    knowUser(c.author.id, c.author.nickname ?? c.author.loginId);
    putListPost(c.id, screenUser(c.author.id), c.title, c.excerpt, "public", c.publishedAt, c.photo);
    all.push(c.id);
    return c.id;
  });
  setHomePicks({
    featured: ids(p.featured),
    hot: p.hot.map((c) => ({ title: c.title, postIds: ids(c.posts) })),
    focus: p.focus.map((c) => ({ title: c.title, lead: c.lead, postIds: ids(c.posts) })),
  }, redraw);
  if (redraw) void loadLikes(all).then(changed);
  return all;
}

// ---- 글 공감 ♡ · 댓글 수 💬 (POST/DELETE /api/posts/:id/like, GET /api/post-counts) ----

/** Real posts I liked, as the server says. A real post's `likes` is the server's whole count, mine included. */
const LIKED = new Set<string>();
export const likedOnServer = (postId: string) => LIKED.has(postId);
/** The ♡ number to show: a real post's count already has my like in it; a stand-in post adds this tab's like. */
export const shownLikes = (post: BlogPost, liked: boolean) => (isServerId(post.id) && !usesLocalAuth() ? post.likes : post.likes + (liked ? 1 : 0));
const COUNT_IDS_MAX = 50;
/** Comment counts of real posts from GET /api/post-counts, for lists whose comments were never loaded. */
const COMMENT_TOTAL = new Map<string, number>();
/** Posts whose comments were read (loadComments): their list is the truth, newer than COMMENT_TOTAL. */
const COMMENTS_READ = new Set<string>();
/** The 💬 number to show: a real post not opened yet uses the server's count; otherwise the comments known here. */
export const shownComments = (postId: string, known: number) =>
  isServerId(postId) && !usesLocalAuth() && !COMMENTS_READ.has(postId) ? COMMENT_TOTAL.get(postId) ?? known : known;

function putLike(postId: string, liked: boolean, likeCount: number) {
  if (liked) LIKED.add(postId); else LIKED.delete(postId);
  const post = POSTS.find((p) => p.id === postId);
  if (post) post.likes = likeCount;
}

/** The ♡ and 💬 numbers of the given real posts, 50 a request. Called by the loaders before they redraw. */
async function loadLikes(ids: string[]): Promise<void> {
  const real = [...new Set(ids.filter(isServerId))];
  const parts: string[][] = [];
  for (let i = 0; i < real.length; i += COUNT_IDS_MAX) parts.push(real.slice(i, i + COUNT_IDS_MAX));
  await Promise.all(parts.map(async (part) => {
    const r = await api<{ items: { postId: string; likeCount: number; liked: boolean; commentCount: number; bookmarked: boolean }[] }>("GET", `/api/post-counts?ids=${part.map(encodeURIComponent).join(",")}`);
    if (r.ok) for (const item of r.data.items) { putLike(item.postId, item.liked, item.likeCount); COMMENT_TOTAL.set(item.postId, item.commentCount); putBookmark(item.postId, item.bookmarked); }
  }));
}

/** 책갈피 (8-14): real posts I bookmarked, newest bookmark first (GET /api/bookmarks; GET /api/post-counts says it per post). */
let BOOKMARKED: string[] = [];
export const bookmarkedOnServer = (postId: string) => BOOKMARKED.includes(postId);
export const serverBookmarks = (): readonly string[] => BOOKMARKED;
function putBookmark(postId: string, on: boolean) {
  const had = BOOKMARKED.includes(postId);
  if (on && !had) BOOKMARKED = [postId, ...BOOKMARKED];
  if (!on && had) BOOKMARKED = BOOKMARKED.filter((id) => id !== postId);
}
/** How many pages of ☰ 북마크 to read (20 a page). */
const BOOKMARK_PAGES_MAX = 10;
type BookmarkItem = { postId: string; post: { author: { id: string; nickname: string | null; loginId: string | null }; title: string; excerpt: string; coverUrl: string | null; visibility: string; publishedAt: string } };
/** ☰ 북마크: my bookmarks with their posts, so the cards can show posts no list has loaded. */
export async function loadBookmarks(): Promise<void> {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < BOOKMARK_PAGES_MAX; page += 1) {
    const r: ApiResult<BookmarkItem[]> = await api<BookmarkItem[]>("GET", `/api/bookmarks${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
    if (!r.ok) return;
    for (const item of r.data) {
      knowUser(item.post.author.id, item.post.author.nickname ?? item.post.author.loginId);
      putListPost(item.postId, screenUser(item.post.author.id), item.post.title, item.post.excerpt, item.post.visibility, item.post.publishedAt, item.post.coverUrl);
      ids.push(item.postId);
    }
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  BOOKMARKED = ids;
  await loadLikes(ids);
  changed();
}
/** 책갈피 on a real post: PUT / DELETE /api/bookmarks/:postId. Returns the server's sentence on failure, else null. */
export async function bookmarkPost(postId: string, on: boolean): Promise<string | null> {
  const r = await api<{ bookmarked: boolean }>(on ? "PUT" : "DELETE", `/api/bookmarks/${encodeURIComponent(postId)}`);
  if (!r.ok) return r.error ?? "북마크하지 못했어요.";
  putBookmark(postId, r.data.bookmarked);
  changed();
  return null;
}

/** ♡ on a real post. Returns the server's sentence on failure (403 공감을 허용하지 않은 글이에요.), else null. */
export async function likePost(postId: string, on: boolean): Promise<string | null> {
  const r = await api<{ liked: boolean; likeCount: number }>(on ? "POST" : "DELETE", `/api/posts/${encodeURIComponent(postId)}/like`);
  if (!r.ok) return r.error ?? "공감하지 못했어요.";
  putLike(postId, r.data.liked, r.data.likeCount);
  changed();
  return null;
}

/**
 * 블로그 홈: the newest public posts of every blog. Not my neighbors' posts show as 추천글 with [이웃추가].
 * The stand-in posts of made-up people go first, so 이웃새글·인기글·탐색 show only real posts once the server answers.
 */
export async function loadFeed(): Promise<void> {
  const ids = await readFeed();
  if (!ids) return;
  await loadLikes(ids);
  changed();
}
/** Puts the feed's posts in and returns their ids; null when the server did not answer. */
async function readFeed(): Promise<string[] | null> {
  const r = await api<{ items: FeedItem[] }>("GET", "/api/feed");
  if (!r.ok) return null;
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (!isServerId(POSTS[i].id)) POSTS.splice(i, 1);
  for (const item of [...r.data.items].reverse()) {
    knowUser(item.author.id, item.author.nickname ?? item.author.loginId);
    rememberSlug(item.id, item.slug);
    putListPost(item.id, screenUser(item.author.id), item.title, item.excerpt, "public", item.publishedAt, item.coverUrl);
  }
  return r.data.items.map((item) => item.id);
}

/** The home's requests leave together with the feed's (#611); the answers are still put in feed first, since both add posts. */
async function loadFeedAndHome(): Promise<void> {
  const asked = askHome();
  const ids = await readFeed();
  await Promise.all([loadLikes(ids ?? []), loadHome(asked)]);
  if (ids) changed();
}

/** The words 블로그 초기화 asks the user to type (BlogResetBody in /api/blog-reset.ts). */
export const BLOG_RESET_CONFIRM = "블로그 초기화";
/** 블로그 초기화 (POST /api/blog/reset, 8-15). Returns the server's sentence on failure, else null. Cannot be undone. */
export async function resetBlog(): Promise<string | null> {
  const r = await api("POST", "/api/blog/reset", { confirm: BLOG_RESET_CONFIRM });
  return r.ok ? null : r.error ?? "블로그를 초기화하지 못했어요.";
}

/** 회원 탈퇴 (유저 시나리오 C19, DELETE /api/me): 화면이 그대로 보내는 확인 문구. */
export const WITHDRAW_CONFIRM = "탈퇴합니다";
export async function withdrawAccount(): Promise<string | null> {
  const r = await api("DELETE", "/api/me", { confirm: WITHDRAW_CONFIRM });
  return r.ok ? null : r.error ?? "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

type StatsSummary = {
  at: string; views: { today: number; yesterday: number; total: number }; visitors: { today: number; yesterday: number; total: number };
  subscribers: number; daily: { date: string; views: number; visitors: number }[]; popular: { postId: string; title: string; reads: number }[];
  channels: { name: string; percent: number }[]; keywords: { word: string; count: number }[];
  /** 방문 통계 표 (last 7 days): count per search site and SNS, 직접·기타 유입, PC·모바일 %. */
  inflow?: { search: { name: string; count: number }[]; sns: { name: string; count: number }[]; other: { name: string; count: number }[]; device: { name: string; percent: number }[] };
};
type StatsPoint = { label: string; total: number; follower: number; mutual: number; other: number };
/** 누적 조회수·방문자 and 구독자 from the server (null until loaded or in vite dev): the screens sum the 30 days otherwise. */
export let STATS_TOTAL: { views: number; visitors: number; subscribers: number } | null = null;
/** 최근 7일 조회수 순위 (GET /api/stats/summary popular): 휴대폰 통계 순위 탭이 그린다 (유저 시나리오 C18). */
export const STATS_POPULAR: { postId: string; title: string; reads: number }[] = [];
/** Days the 방문분석 split (피이웃·서로이웃) is worked out over. */
const SPLIT_DAYS = 30;
/**
 * 통계 (8-8): my blog's real numbers into the arrays the 통계·블로그관리 screens draw (30 days of views and visitors, 유입,
 * 피이웃·서로이웃 share, 유입 경로), the server's today, and each popular post's 7-day reads.
 */
export async function loadStats(): Promise<void> {
  const [s, split, refs] = await Promise.all([
    retrying(() => api<StatsSummary>("GET", "/api/stats/summary")),
    api<StatsPoint[]>("GET", `/api/stats?metric=views&period=day&count=${SPLIT_DAYS}`),
    api<{ url: string; count: number; lastAt: string }[]>("GET", "/api/stats/referrers?days=3&sort=latest"),
  ]);
  if (!s.ok) return;
  const d = s.data;
  setToday(d.at);
  DAILY_VIEWS.splice(0, DAILY_VIEWS.length, ...d.daily.map((x) => x.views));
  DAILY_VISITORS.splice(0, DAILY_VISITORS.length, ...d.daily.map((x) => x.visitors));
  INFLOW_CHANNELS.splice(0, INFLOW_CHANNELS.length, ...d.channels.map((c): [string, number] => [c.name, c.percent]));
  INFLOW_KEYWORDS.splice(0, INFLOW_KEYWORDS.length, ...d.keywords.map((k): [string, number] => [k.word, k.count]));
  if (d.inflow) {
    const rows = (list: { name: string; count: number }[]) => list.map((r): [string, number] => [r.name, r.count]);
    INFLOW_DETAIL.search.splice(0, INFLOW_DETAIL.search.length, ...rows(d.inflow.search));
    INFLOW_DETAIL.sns.splice(0, INFLOW_DETAIL.sns.length, ...rows(d.inflow.sns));
    INFLOW_DETAIL.other.splice(0, INFLOW_DETAIL.other.length, ...rows(d.inflow.other));
    INFLOW_DETAIL.device.splice(0, INFLOW_DETAIL.device.length, ...d.inflow.device.map((r): [string, number] => [r.name, r.percent]));
  }
  STATS_TOTAL = { views: d.views.total, visitors: d.visitors.total, subscribers: d.subscribers };
  for (const p of POSTS) if (p.userId === ME) p.reads = 0;
  STATS_POPULAR.splice(0, STATS_POPULAR.length, ...d.popular);
  for (const p of d.popular) { const post = POSTS.find((x) => x.id === p.postId); if (post) post.reads = p.reads; }
  if (split.ok) {
    const sum = split.data.reduce((a, p) => ({ total: a.total + p.total, follower: a.follower + p.follower, mutual: a.mutual + p.mutual }), { total: 0, follower: 0, mutual: 0 });
    VISIT_SPLIT.follower = sum.total ? sum.follower / sum.total : 0;
    VISIT_SPLIT.mutual = sum.total ? sum.mutual / sum.total : 0;
  }
  if (refs.ok) REFERRERS.splice(0, REFERRERS.length, ...refs.data.map((r) => ({ url: r.url, count: r.count, at: r.lastAt })));
  changed();
}

const LANDING_PATH = typeof location === "undefined" ? "" : location.pathname;
let referrerSent = false;
/** 글 보기: count this read for the writer's 통계 (POST /api/posts/:id/read). The server skips my own posts and repeats. */
export function recordRead(postId: string) {
  // document.referrer stays the same while moving inside this app, so it is where the reader came from only for the post the
  // tab opened on. The server drops this site's own pages too.
  const landed = location.pathname === LANDING_PATH && !referrerSent;
  referrerSent = true;
  const from = landed && document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : null;
  void api("POST", `/api/posts/${encodeURIComponent(postId)}/read`, { referrer: from });
}

export type SearchSort = "latest" | "popular" | "accuracy";
type SearchItem = FeedItem & { topic: string | null; likeCount: number };
/**
 * 탐색 검색 (GET /api/search, 8-9): one page of public posts matching q (title or text) and topic. The posts join POSTS so the
 * grid and rows show them; returns their ids in order and where the next page starts, or the server's sentence.
 */
export async function searchPosts(q: string, topic: string | null, sort: SearchSort, cursor: string | null): Promise<{ ids: string[]; next: string | null } | { error: string }> {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (topic) params.set("topic", topic);
  params.set("sort", sort);
  if (cursor) params.set("cursor", cursor);
  const r = await api<SearchItem[]>("GET", `/api/search?${params}`);
  if (!r.ok) return { error: r.error ?? "검색하지 못했어요." };
  for (const item of r.data) {
    knowUser(item.author.id, item.author.nickname ?? item.author.loginId);
    rememberSlug(item.id, item.slug);
    putListPost(item.id, screenUser(item.author.id), item.title, item.excerpt, "public", item.publishedAt, item.coverUrl);
    const post = POSTS.find((p) => p.id === item.id);
    if (post) post.likes = item.likeCount;
  }
  changed();
  return { ids: r.data.map((item) => item.id), next: r.nextCursor };
}

/** 이웃목록: the stand-in neighbors make way for my real ones (내가 추가한 · 나를 추가한). */
export async function loadNeighbors(): Promise<void> {
  const [out, inc] = await Promise.all([
    api<{ items: NeighborItem[] }>("GET", "/api/neighbors?direction=out"),
    api<{ items: NeighborItem[] }>("GET", "/api/neighbors?direction=in"),
  ]);
  const fill = (list: Neighbor[], items: NeighborItem[]) => list.splice(0, list.length, ...items.map((n) => ({ userId: n.userId, mutual: n.mutual, addedAt: n.addedAt, groupId: n.groupId ?? null })));
  const all = [...(out.ok ? out.data.items : []), ...(inc.ok ? inc.data.items : [])];
  await Promise.all([...new Set(all.map((n) => n.userId))].map(ensureUser));
  if (out.ok) fill(MY_NEIGHBORS, out.data.items);
  if (inc.ok) fill(NEIGHBORS_OF_ME, inc.data.items);
  changed();
  await loadNeighborGroups();
}

// ---- 이웃 그룹 (button_action.md 8-7: [새그룹], ⋮ 그룹 이동; /api/neighbor-groups, PATCH /api/neighbors/:userId) ----

/** My groups with their counts (GET /api/neighbor-groups). */
export async function loadNeighborGroups(): Promise<void> {
  const r = await api<NeighborGroup[]>("GET", "/api/neighbor-groups");
  if (!r.ok) return;
  NEIGHBOR_GROUPS.splice(0, NEIGHBOR_GROUPS.length, ...r.data);
  changed();
}

/** 새그룹 (POST /api/neighbor-groups). Returns the server's sentence when it fails. */
export async function createNeighborGroup(name: string): Promise<string | null> {
  const r = await api("POST", "/api/neighbor-groups", { name });
  if (!r.ok) return r.error ?? "그룹을 만들지 못했어요.";
  await loadNeighborGroups();
  return null;
}

/** 그룹 이름 바꾸기 (PATCH /api/neighbor-groups/:id). */
export async function renameNeighborGroup(id: string, name: string): Promise<string | null> {
  const r = await api("PATCH", `/api/neighbor-groups/${encodeURIComponent(id)}`, { name });
  if (!r.ok) return r.error ?? "그룹 이름을 바꾸지 못했어요.";
  await loadNeighborGroups();
  return null;
}

/** 그룹 지우기 (DELETE /api/neighbor-groups/:id). Its neighbors stay, with no group. */
export async function deleteNeighborGroup(id: string): Promise<string | null> {
  const r = await api("DELETE", `/api/neighbor-groups/${encodeURIComponent(id)}`);
  if (!r.ok) return r.error ?? "그룹을 지우지 못했어요.";
  MY_NEIGHBORS.forEach((n) => { if (n.groupId === id) n.groupId = null; });
  await loadNeighborGroups();
  return null;
}

/** ⋮ 그룹 이동 (PATCH /api/neighbors/:userId { groupId }); null = 그룹 없음. */
export async function moveNeighbor(userId: string, groupId: string | null): Promise<string | null> {
  const r = await api("PATCH", `/api/neighbors/${encodeURIComponent(serverUser(userId))}`, { groupId });
  if (!r.ok) return r.error ?? "그룹을 옮기지 못했어요.";
  const n = MY_NEIGHBORS.find((x) => x.userId === userId);
  if (n) n.groupId = groupId;
  await loadNeighborGroups();
  return null;
}

/** [이웃추가] / [이웃] (POST·DELETE /api/neighbors/:userId). Returns the server's sentence when it fails. */
export async function setNeighbor(userId: string, on: boolean): Promise<string | null> {
  const r = await api(on ? "POST" : "DELETE", `/api/neighbors/${encodeURIComponent(userId)}`);
  if (!r.ok) return r.error ?? "이웃을 바꾸지 못했어요.";
  // loadProfile: 그 블로그의 "n명의 이웃"을 바로 다시 받는다(유저 시나리오 B6 문제 1, 전에는 새로고침해야 바뀜).
  await Promise.all([loadNeighbors(), loadFeed(), loadProfile(userId)]);
  return null;
}

/** 알림: likes and comments on my posts and people who added me, from the server. */
export async function loadNotices(): Promise<void> {
  const r = await api<{ items: NoticeItem[] }>("GET", "/api/notifications");
  if (!r.ok) return;
  await Promise.all([...new Set(r.data.items.map((n) => n.actorId))].map(ensureUser));
  NOTICES.splice(0, NOTICES.length, ...r.data.items.map((n): BlogNotice => ({
    id: n.id, kind: n.kind, userId: screenUser(n.actorId), ...(n.postId ? { postId: n.postId } : {}), at: n.at, read: n.read,
  })));
  changed();
}

/** Opening 알림 reads them all (POST /api/notifications/read). */
export async function readNotices(): Promise<void> {
  if (!NOTICES.some((n) => !n.read)) return;
  const r = await api("POST", "/api/notifications/read", {});
  if (!r.ok) return;
  NOTICES.forEach((n) => { n.read = true; });
  changed();
}

/** 알림 지우기: one (DELETE /api/notifications/:id) or all (DELETE /api/notifications). Returns the server's sentence on failure. */
export async function deleteNotices(id?: string): Promise<string | null> {
  const r = await api("DELETE", id ? `/api/notifications/${encodeURIComponent(id)}` : "/api/notifications");
  if (!r.ok) return r.error ?? "알림을 지우지 못했어요.";
  for (let i = NOTICES.length - 1; i >= 0; i -= 1) if (!id || NOTICES[i].id === id) NOTICES.splice(i, 1);
  changed();
  return null;
}

/** 서로이웃 신청: people who added me that I have not added back (GET /api/neighbors/requests). null when it failed. */
export async function loadNeighborRequests(): Promise<{ userId: string; requestedAt: string }[] | null> {
  const r = await api<{ userId: string; requestedAt: string }[]>("GET", "/api/neighbors/requests");
  if (!r.ok) return null;
  await Promise.all([...new Set(r.data.map((n) => n.userId))].map(ensureUser));
  return r.data;
}

/** Someone else's blog: their name and public posts (GET /api/blogs/:id/posts). */
export async function loadBlog(userId: string): Promise<void> {
  if (userId === me?.id) return;
  await ensureUser(userId);
  await Promise.all([loadCategories(userId), loadProfile(userId)]);
  const r = await blogList(userId);
  if (!r.ok) return;
  for (const item of [...r.data].reverse()) {
    putListPost(item.id, userId, item.title, item.excerpt, item.visibility, item.publishedAt, coverOf(item));
    const p = POSTS.find((x) => x.id === item.id);
    if (p) p.category = categoryName(item.categoryId);
  }
  await loadLikes(r.data.map((item) => item.id));
  changed();
}

// ---- 카테고리·블로그 프로필·글 삭제·댓글 고치기/지우기·신고·테마 ----

type CategoryNode = { id: string; name: string; count?: number; children: { id: string; name: string; count?: number }[] };
/**
 * Category id → name, for every blog read so far. A post without a category reads 카테고리 없음, as in 글 관리
 * (2026-12-09; it used to read 게시판 here). An id whose blog's list has not arrived yet still shows 게시판.
 */
const categoryNames = new Map<string, string>();
const categoryName = (id: string | null | undefined) => (id ? categoryNames.get(id) || CATEGORY : NO_CATEGORY);
/** My tree as the server has it, and its revision for the next save (If-Match). */
let myTree: { tree: CategoryNode[]; revision: number } = { tree: [], revision: 1 };
export const myCategoryTree = () => myTree;
/** My own category with this name. Only mine: other blogs have categories of the same name, and the server takes only my ids. */
export const categoryIdOf = (name: string) => myTree.tree.flatMap((c) => [c, ...(c.children ?? [])]).find((c) => c.name === name)?.id ?? null;

/** 함께 쓰는 카테고리 (팀장 2026-12-16): every member's category names, most used first (GET /api/categories/shared). */
let sharedNames: string[] = [];
export const sharedCategories = () => sharedNames;
export async function loadSharedCategories(): Promise<void> {
  if (usesLocalAuth()) return;
  const r = await api<{ names: string[] }>("GET", "/api/categories/shared");
  if (!r.ok || !r.data) return;
  sharedNames = r.data.names;
  changed();
}

export const CATEGORY_NAME_MAX = 40;
/** [직접입력] → [저장], and a shared name my blog does not have yet (POST /api/categories). Answers the saved name and id. */
export async function addCategory(name: string): Promise<{ id: string; name: string } | { error: string }> {
  if (usesLocalAuth()) {
    sharedNames = [...new Set([...sharedNames, name.trim()])];
    changed();
    return { id: name.trim(), name: name.trim() };
  }
  const r = await api<{ id: string; name: string }>("POST", "/api/categories", { name });
  if (!r.ok || !r.data) return { error: r.fields[0]?.message ?? r.error ?? "카테고리를 저장하지 못했어요." };
  if (me) await loadCategories(me.id);
  return r.data;
}

/** A blog's categories (GET /api/blogs/:id/categories; mine from GET /api/categories with its revision). */
export async function loadCategories(userId: string): Promise<void> {
  const mine = userId === me?.id;
  const r = await retrying(() => api<CategoryNode[]>("GET", mine ? "/api/categories" : `/api/blogs/${encodeURIComponent(userId)}/categories`));
  if (!r.ok) return;
  const names: string[] = [];
  for (const node of r.data) {
    categoryNames.set(node.id, node.name);
    names.push(node.name);
    for (const leaf of node.children ?? []) { categoryNames.set(leaf.id, leaf.name); names.push(leaf.name); }
  }
  // Only real categories: a blog without any lists none (분류 전체보기 still shows every post).
  CATEGORIES[mine ? ME : userId] = names;
  if (mine) myTree = { tree: r.data, revision: r.revision ?? 1 };
  changed();
}

/** [변경사항 저장] of 카테고리 관리: the whole tree (PUT /api/categories, If-Match). Returns the server's sentence when it fails. */
export async function saveCategories(tree: { id?: string; name: string; children: { id?: string; name: string }[] }[]): Promise<string | null> {
  const r = await api("PUT", "/api/categories", { tree }, { "If-Match": String(myTree.revision) });
  if (!r.ok) return r.error ?? "카테고리를 저장하지 못했어요.";
  if (me) await loadCategories(me.id);
  return null;
}

/** The four blog photos (#376): photo ids, null when empty. */
export type ProfilePhotos = { image: string | null; cover: string | null; icon: string | null; favicon: string | null };
type BlogSection = { key: "intro" | "popular"; visible: boolean };
type BlogView = "grid" | "list" | "card";
/** GET /api/blogs/:id (server api/blog-profile.ts BlogProfile). */
type Profile = {
  userId: string; title: string | null; nickname: string | null; intro: string;
  phone?: string | null; sections?: BlogSection[]; defaultView?: BlogView;
  neighborCount?: number; categoryDisplay?: { nameLength: number; showCount: boolean };
  contentShare?: { noRightClick: boolean; source: boolean; ccl: boolean; paragraphSpace?: boolean };
  featuredPostIds?: string[];
  sidebarLayout?: { modules: string[]; menu: string[]; links: { url: string; name: string }[] };
} & Partial<ProfilePhotos>;
/** GET /api/blog: mine, with the saved phone whatever its public flag. */
export type MyBlogProfile = Profile & { titleSaved: boolean; phonePublic: boolean };
/** sections [{ key, visible }] → { intro, popular } (a missing one is shown, as the server's default). */
const shownSections = (list: BlogSection[] | undefined) => ({
  intro: list?.find((x) => x.key === "intro")?.visible ?? true,
  popular: list?.find((x) => x.key === "popular")?.visible ?? true,
});
/** Where a saved photo is drawn from (GET /api/media/:id). */
export const mediaUrl = (id: string) => `/api/media/${encodeURIComponent(id)}`;
const photoUrl = (id: string | null | undefined) => (id ? mediaUrl(id) : undefined);
/** 블로그 이름·별명·소개와 사진 네 칸 (GET /api/blogs/:id, 8-5). */
export async function loadProfile(userId: string): Promise<void> {
  const r = await api<Profile>("GET", `/api/blogs/${encodeURIComponent(userId)}`);
  if (!r.ok) return;
  const key = screenUser(userId);
  const name = r.data.nickname ?? USERS[key]?.name ?? "알 수 없음";
  const image = photoUrl(r.data.image);
  USERS[key] = {
    ...(USERS[key] ?? { id: key, avatar: DEFAULT_AVATAR }), id: key, name, blogTitle: r.data.title ?? `${name}님의 블로그`, intro: r.data.intro,
    avatar: image ?? DEFAULT_AVATAR, image, cover: photoUrl(r.data.cover), icon: photoUrl(r.data.icon), favicon: photoUrl(r.data.favicon),
    phone: r.data.phone ?? null, sections: shownSections(r.data.sections), defaultView: r.data.defaultView,
    neighborCount: r.data.neighborCount, categoryDisplay: r.data.categoryDisplay, contentShare: r.data.contentShare, featured: r.data.featuredPostIds ?? [],
    sidebarLayout: r.data.sidebarLayout,
  };
  changed();
}

/** 꾸미기를 저장한 뒤 (유저 시나리오 C15) 내 블로그 사이드바가 바로 새 설정으로 그리게 내 프로필을 다시 읽는다. */
export function reloadMyProfile(): void {
  if (me) void loadProfile(me.id);
}

/** 홈편집이 여는 내 블로그 정보 (GET /api/blog, #390): 공개 여부와 관계없이 저장한 전화번호와 공개 여부까지. null when it failed. */
export async function loadMyBlog(): Promise<MyBlogProfile | null> {
  const r = await api<MyBlogProfile>("GET", "/api/blog");
  return r.ok && r.data ? r.data : null;
}

/** 홈편집 [적용]에서 사진 말고 더 보내는 칸 (#390). */
export type HomeEditPatch = { phone?: string | null; phoneConsent?: boolean; phonePublic?: boolean; sections?: BlogSection[]; defaultView?: BlogView };

/** 블로그 정보 저장 (PATCH /api/blog, If-Match from GET /api/blog). */
export async function saveMyProfile(patch: { title?: string; nickname?: string; intro?: string } & Partial<ProfilePhotos> & HomeEditPatch): Promise<string | null> {
  const cur = await api("GET", "/api/blog");
  if (!cur.ok) return cur.error ?? "블로그 정보를 불러오지 못했어요.";
  const r = await api("PATCH", "/api/blog", patch, { "If-Match": String(cur.revision ?? 1) });
  if (!r.ok) return r.fields[0]?.message ?? r.error ?? "블로그 정보를 저장하지 못했어요.";
  if (me) { if (patch.nickname) me = { ...me, nickname: patch.nickname }; await loadProfile(me.id); }
  return null;
}

/**
 * Upload the blog photos the user picked (POST /api/media/images, one by one) for saveMyProfile (#395).
 * Returns their ids, or the server's sentence when one fails (then nothing is saved).
 */
export async function uploadProfilePhotos(files: Partial<Record<keyof ProfilePhotos, File>>): Promise<Partial<ProfilePhotos> | string> {
  const ids: Partial<ProfilePhotos> = {};
  for (const [key, file] of Object.entries(files) as [keyof ProfilePhotos, File | undefined][]) {
    if (!file) continue;
    const r = await uploadPhoto(file);
    if ("error" in r) return r.error;
    ids[key] = r.id;
  }
  return ids;
}

/** 글 삭제 = 휴지통 (DELETE /api/posts { ids }). */
export async function deletePosts(ids: string[]): Promise<string | null> {
  const r = await api("DELETE", "/api/posts", { ids });
  if (!r.ok) return r.error ?? "삭제하지 못했어요.";
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (ids.includes(POSTS[i].id)) POSTS.splice(i, 1);
  changed();
  return null;
}

/** 댓글 수정 (PATCH /api/comments/:id) / 삭제 (DELETE). Then the post's comments again. */
export async function editComment(postId: string, id: string, text: string): Promise<string | null> {
  const r = await api("PATCH", `/api/comments/${encodeURIComponent(id)}`, { text });
  if (!r.ok) return r.error ?? "댓글을 고치지 못했어요.";
  await loadComments(postId);
  return null;
}
/** Real comments I liked, as the server says (GET /api/posts/:id/comments gives likeCount and liked). */
const COMMENT_LIKED = new Set<string>();
export const commentLikedOnServer = (id: string) => COMMENT_LIKED.has(id);
const findComment = (list: BlogComment[], id: string): BlogComment | undefined => {
  for (const c of list) { if (c.id === id) return c; const r = findComment(c.replies, id); if (r) return r; }
  return undefined;
};
/** ♡ on a real comment (POST/DELETE /api/comments/:id/like). The server's sentence on failure, else null. */
export async function likeComment(id: string, on: boolean): Promise<string | null> {
  const r = await api<{ liked: boolean; likeCount: number }>(on ? "POST" : "DELETE", `/api/comments/${encodeURIComponent(id)}/like`);
  if (!r.ok) return r.error ?? "공감하지 못했어요.";
  if (r.data.liked) COMMENT_LIKED.add(id); else COMMENT_LIKED.delete(id);
  const c = findComment(COMMENTS, id);
  if (c) c.likes = r.data.likeCount;
  changed();
  return null;
}
export async function deleteComment(postId: string, id: string): Promise<string | null> {
  const r = await api("DELETE", `/api/comments/${encodeURIComponent(id)}`);
  if (!r.ok) return r.error ?? "댓글을 지우지 못했어요.";
  await loadComments(postId);
  return null;
}

/** 신고하기 (POST /api/reports). */
export async function sendReport(targetType: string, targetId: string, reason: string, detail?: string): Promise<string | null> {
  const r = await api("POST", "/api/reports", { targetType, targetId, reason, ...(detail ? { detail } : {}) });
  return r.ok ? null : r.error ?? "신고하지 못했어요.";
}

/** 테마 저장 (PATCH /api/me { theme }); the account remembers it. */
/** 테마 저장 (PATCH /api/me). 저장하지 못하면 false (유저 시나리오 C6: 요청이 막혀도 안내 없이 넘어가던 것). */
export async function saveTheme(dark: boolean): Promise<boolean> {
  if (!me) return true;
  const r = await api("PATCH", "/api/me", { theme: dark ? "dark" : "light" });
  if (!r.ok) return false;
  me = { ...me, theme: dark ? "dark" : "light" };
  return true;
}

// ---- 글쓰기: 사진 올리기·수정하기 ----

/** One multipart upload (field "file", Idempotency-Key): the 201 data or the server's sentence. */
async function upload<T>(path: string, file: File, failed: string, fields: Record<string, string> = {}): Promise<T | { error: string }> {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  try {
    const res = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Idempotency-Key": crypto.randomUUID() }, body: form });
    const json = (await res.json().catch(() => null)) as { data?: T; error?: string } | null;
    return res.ok && json?.data ? json.data : { error: json?.error ?? failed };
  } catch {
    return { error: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
}

/** 사진 올리기 (POST /api/media/images). Returns the photo id or the server's sentence. */
export const uploadPhoto = (file: File) => upload<{ id: string }>("/api/media/images", file, "사진을 올리지 못했어요.");
/** 사진 편집 저장 (3-2, #347): the edited picture as a new photo, remembering the photo it was made from. */
export const uploadEditedPhoto = (file: File, editedFrom: string) => upload<{ id: string }>("/api/media/images", file, "편집한 사진을 저장하지 못했어요.", { editedFrom });
/** 파일 첨부 (POST /api/media/files, 3-5). Returns the file's id, name and size or the server's sentence. */
export const uploadFile = (file: File) => upload<{ id: string; fileName: string; bytes: number }>("/api/media/files", file, "파일을 올리지 못했어요.");

export type EditablePost = { title: string; doc: Node; visibility: string; tags: string[]; categoryId: string | null; options: PublishOptions; topic: string | null; revision: number; adminLocked: boolean; coverPhotoId?: string | null; isNotice?: boolean };
/** 발행 창 시작 값 (A20·A22): GET /api/posts/publish-defaults. "기본값으로 유지"로 저장한 값, 없으면 콘텐츠 설정의 기본 글 상태. */
export async function loadPublishDefaults(): Promise<{ categoryId: string | null; visibility: string; options: PublishOptions; topic: string | null } | null> {
  const r = await api<{ categoryId: string | null; visibility: string; options: PublishOptions; topic: string | null }>("GET", "/api/posts/publish-defaults");
  return r.ok && r.data ? r.data : null;
}

/** 수정하기: my post as the editor needs it (GET /api/posts/:id?for=edit, with its revision). */
export async function loadForEdit(id: string): Promise<EditablePost | null> {
  const r = await api<{ title: string; doc: Node; visibility: string; tags: string[]; categoryId: string | null; options: PublishOptions; topic: string | null; adminLocked?: boolean; coverPhotoId?: string | null; isNotice?: boolean }>("GET", `/api/posts/${encodeURIComponent(id)}?for=edit`);
  if (!r.ok) return null;
  return { ...r.data, adminLocked: r.data.adminLocked === true, revision: r.revision ?? 1 };
}

/** 수정 발행 (PATCH /api/posts/:id, If-Match). */
export async function updatePost(id: string, revision: number, title: string, doc: Node, fields: PublishFields): Promise<string | null> {
  const r = await api("PATCH", `/api/posts/${encodeURIComponent(id)}`, { title, doc, ...fields }, { "If-Match": String(revision) });
  if (!r.ok) return r.error ?? "고치지 못했어요.";
  await loadPost(id);
  return null;
}

/** 글 관리 → 상태·카테고리 변경 (PATCH /api/posts/bulk). The list is read again afterwards. */
export async function changePosts(ids: string[], change: { visibility?: "public" | "private"; categoryId?: string | null }): Promise<string | null> {
  const r = await api("PATCH", "/api/posts/bulk", { ids, ...change });
  if (!r.ok) return r.error ?? "바꾸지 못했어요.";
  await loadMyPosts();
  changed();
  return null;
}

// ---- 글 관리 목록 (GET /api/manage/posts, 8-13) ----

export type ManageQuery = { state: "all" | "public" | "private" | "protected" | "scheduled"; category?: string; field: "title" | "content" | "tag"; q: string; sort: "latest" | "oldest"; page: number };
export type ManageRow = { id: string; title: string; categoryId: string | null; visibility: "public" | "private" | "protected" | "neighbor" | "mutual"; publishedAt: string; adminLocked: boolean; slug?: string | null; publishAt?: string | null };
export type ManagePage = { items: ManageRow[]; total: number; page: number; pageSize: number };
/** My category's name for a manage row; "" when the post has none (the screen shows "카테고리 없음"). */
export const categoryLabel = (id: string | null) => (id ? categoryNames.get(id) ?? "" : "");

/** One page of my published posts with the 보기·검색·정렬 the screen picked. category is an id or "none". */
export async function loadManagePosts(query: ManageQuery): Promise<ManagePage | { error: string }> {
  const params = new URLSearchParams({ state: query.state, sort: query.sort, page: String(query.page), field: query.field });
  if (query.category) params.set("category", query.category);
  if (query.q.trim()) params.set("q", query.q.trim());
  const r = await api<ManagePage>("GET", `/api/manage/posts?${params}`);
  if (r.ok) for (const row of r.data.items) rememberSlug(row.id, row.slug);
  return r.ok ? r.data : { error: r.error ?? "글 목록을 불러오지 못했어요." };
}

// ---- 태그 (GET /api/tags, GET /api/blogs/:id/tags, 1-3) ----

export type TagCount = { tag: string; count: number };
/** A blog's tags with their post counts: mine are every published post's, someone else's public posts' only. */
export async function loadTags(owner: string, sort: "popular" | "name"): Promise<TagCount[]> {
  if (!me) return [];
  const path = owner === ME ? "/api/tags" : `/api/blogs/${encodeURIComponent(serverUser(owner))}/tags`;
  const r = await api<TagCount[]>("GET", `${path}?sort=${sort}`);
  return r.ok ? r.data : [];
}

/** 블로그 글 목록 정렬(과제 명세 (1)-필수1, 8-5): 최신순(기본)·오래된순, 발행 시각 기준. */
export type BlogPostSort = "latest" | "oldest";
/**
 * One blog's post ids in the server's order (GET /api/blogs/:id/posts?tag=&sort=), with the posts put into the lists;
 * null when it failed. Reads up to LIST_PAGES pages like the other blog lists.
 */
export async function loadBlogPostOrder(owner: string, query: { tag: string | null; sort: BlogPostSort }): Promise<string[] | null> {
  if (!me) return null;
  const params = new URLSearchParams({ sort: query.sort });
  if (query.tag) params.set("tag", query.tag);
  const r = await blogList(serverUser(owner), params.toString());
  if (!r.ok) return null;
  for (const item of [...r.data].reverse()) {
    if (!POSTS.some((p) => p.id === item.id)) putListPost(item.id, owner, item.title, item.excerpt, item.visibility, item.publishedAt, coverOf(item));
    const p = POSTS.find((x) => x.id === item.id);
    if (p) p.category = categoryName(item.categoryId);
  }
  changed();
  return r.data.map((i) => i.id);
}

// ── 방명록 (GET/POST /api/blogs/:userId/guestbook, DELETE …/:id; 관리 /api/manage/guestbook; backend/README.md 방명록) ──
export interface GuestbookEntry { id: string; userId: string; text: string; at: string; canDelete: boolean; deletedAt?: string | null }
interface ServerGuestbookEntry { id: string; writer: { id: string; nickname: string | null }; text: string; createdAt: string; canDelete?: boolean; deletedAt?: string | null }
const toGuestbook = (e: ServerGuestbookEntry): GuestbookEntry => {
  knowUser(e.writer.id, e.writer.nickname);
  return { id: e.id, userId: screenUser(e.writer.id), text: e.text, at: e.createdAt, canDelete: e.canDelete ?? true, deletedAt: e.deletedAt ?? null };
};
export type GuestbookPage = { items: GuestbookEntry[]; nextCursor: string | null } | { error: string };
const toGuestbookPage = (r: { ok: boolean; data: ServerGuestbookEntry[]; error: string | null; nextCursor: string | null }): GuestbookPage =>
  r.ok ? { items: r.data.map(toGuestbook), nextCursor: r.nextCursor } : { error: r.error ?? "방명록을 불러오지 못했어요." };
/** One page of a blog's 방명록, newest first. */
export async function loadGuestbook(owner: string, cursor: string | null = null): Promise<GuestbookPage> {
  const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return toGuestbookPage(await api<ServerGuestbookEntry[]>("GET", `/api/blogs/${encodeURIComponent(serverUser(owner))}/guestbook${q}`));
}
/** 방명록 남기기 → the saved entry, or the server's sentence. */
export async function writeGuestbook(owner: string, text: string): Promise<GuestbookEntry | string> {
  const r = await api<ServerGuestbookEntry>("POST", `/api/blogs/${encodeURIComponent(serverUser(owner))}/guestbook`, { text });
  if (r.ok) { changed(); return toGuestbook(r.data); }
  return r.error ?? "방명록을 남기지 못했어요.";
}
/** 방명록 지우기 (the writer or the blog owner). null when done. */
export async function deleteGuestbook(owner: string, id: string): Promise<string | null> {
  const r = await api("DELETE", `/api/blogs/${encodeURIComponent(serverUser(owner))}/guestbook/${encodeURIComponent(id)}`);
  return r.ok ? null : r.error ?? "방명록을 지우지 못했어요.";
}
/** 방명록 관리 · 휴지통 of my blog; q finds text. */
export async function loadManageGuestbook(trash: boolean, q: string, cursor: string | null = null): Promise<GuestbookPage> {
  const params = new URLSearchParams();
  if (trash) params.set("trash", "1");
  if (q.trim()) params.set("q", q.trim());
  if (cursor) params.set("cursor", cursor);
  const s = params.toString();
  return toGuestbookPage(await api<ServerGuestbookEntry[]>("GET", `/api/manage/guestbook${s ? `?${s}` : ""}`));
}
/** 휴지통으로 · 복구 · 영구 삭제 of my blog's entries → how many changed, or the server's sentence. */
export async function changeManageGuestbook(action: "trash" | "restore" | "delete", ids: string[]): Promise<number | string> {
  const r = action === "delete" ? await api<{ changed: number }>("DELETE", "/api/manage/guestbook", { ids })
    : await api<{ changed: number }>("POST", `/api/manage/guestbook/${action}`, { ids });
  return r.ok ? r.data.changed : r.error ?? "바꾸지 못했어요.";
}

// ---- 수정 이력 (#332, 명세 (1)-선택2): my published post's earlier titles and bodies (GET/POST /api/posts/:id/revisions…). ----

export type RevisionItem = { revision: number; title: string; createdAt: string };
export type RevisionDetail = RevisionItem & { doc: JSONContent };

/** The list, newest first (at most 50). null when it could not be read. */
export async function loadRevisions(postId: string): Promise<RevisionItem[] | null> {
  const r = await api<RevisionItem[]>("GET", `/api/posts/${encodeURIComponent(postId)}/revisions`);
  return r.ok ? r.data : null;
}

/** One revision with its body. null when it is gone. */
export async function loadRevision(postId: string, revision: number): Promise<RevisionDetail | null> {
  const r = await api<RevisionDetail>("GET", `/api/posts/${encodeURIComponent(postId)}/revisions/${revision}`);
  return r.ok ? r.data : null;
}

/**
 * 되돌리기: the post's title and body become that revision's (the replaced ones are kept as a revision too). If-Match is the
 * post's revision now, read first (GET ?for=edit). null when done (the post is read again), else what to say.
 */
export async function restoreRevision(postId: string, revision: number): Promise<string | null> {
  const now = await api("GET", `/api/posts/${encodeURIComponent(postId)}?for=edit`);
  if (!now.ok || now.revision === null) return now.error ?? "글을 불러오지 못했어요.";
  const r = await api("POST", `/api/posts/${encodeURIComponent(postId)}/revisions/${revision}/restore`, undefined, { "If-Match": String(now.revision) });
  if (r.status === 409) return "그사이 글이 바뀌었어요. 다시 시도해 주세요.";
  if (!r.ok) return r.fields[0]?.message ?? r.error ?? "되돌리지 못했어요. 잠시 후 다시 시도해 주세요.";
  await loadPost(postId);
  return null;
}

// ---- 공지·페이지·서식 관리 (#317, 8-13): GET/DELETE /api/manage/notices|pages|templates ----

export type ManageKind = "notice" | "page" | "template";
const MANAGE_KIND_PATH: Record<ManageKind, string> = { notice: "notices", page: "pages", template: "templates" };
export type ManageKindRow = { id: string; title: string; at: string };
export type ManageKindPage = { items: ManageKindRow[]; total: number; page: number; pageSize: number };

// ---- 글 휴지통 (약관 제9조: 30일 보관, 그 안에는 복구) ----

export type PostTrashRow = { id: string; title: string; kind: "post" | "notice" | "page"; deletedAt: string; purgeAt: string };
export type PostTrashPage = { items: PostTrashRow[]; total: number; page: number; pageSize: number };
/** GET /api/manage/trash?page=&q=: my deleted posts, newest deletion first (20 a page). */
export async function loadPostTrash(page: number, q: string): Promise<PostTrashPage | { error: string }> {
  const params = new URLSearchParams({ page: String(page) });
  if (q.trim()) params.set("q", q.trim());
  const r = await api<PostTrashPage>("GET", `/api/manage/trash?${params}`);
  return r.ok ? r.data : { error: r.error ?? "휴지통을 불러오지 못했어요." };
}
export type PostTrashDetail = PostTrashRow & { doc: JSONContent };
/** GET /api/manage/trash/:id: one deleted post with its body. A string is what to say when it could not be read. */
export async function loadTrashPost(id: string): Promise<PostTrashDetail | string> {
  const r = await api<PostTrashDetail>("GET", `/api/manage/trash/${encodeURIComponent(id)}`);
  return r.ok ? r.data : r.error ?? "지운 글을 불러오지 못했어요.";
}
/** POST /api/manage/trash/restore { ids }: back where they were; my blog list is read again. */
export async function restorePosts(ids: string[]): Promise<string | null> {
  const r = await api("POST", "/api/manage/trash/restore", { ids });
  if (!r.ok) return r.error ?? "되살리지 못했어요.";
  await loadMyPosts();
  return null;
}

/** DELETE /api/manage/trash { ids }: removed for good. null when done, else what to say. */
export async function purgePosts(ids: string[]): Promise<string | null> {
  const r = await api("DELETE", "/api/manage/trash", { ids });
  return r.ok ? null : r.error ?? "완전히 지우지 못했어요.";
}

/** One page (20) of my notices, pages (newest publish first) or templates (newest save first); q searches titles. */
export async function loadManageKind(kind: ManageKind, page: number, q: string): Promise<ManageKindPage | { error: string }> {
  const params = new URLSearchParams({ page: String(page) });
  if (q.trim()) params.set("q", q.trim());
  type Item = { id: string; title: string; publishedAt?: string | null; savedAt?: string; slug?: string | null };
  const r = await api<{ items: Item[]; total: number; page: number; pageSize: number }>("GET", `/api/manage/${MANAGE_KIND_PATH[kind]}?${params}`);
  if (!r.ok) return { error: r.error ?? "목록을 불러오지 못했어요." };
  for (const i of r.data.items) rememberSlug(i.id, i.slug);
  return { ...r.data, items: r.data.items.map((i) => ({ id: i.id, title: i.title, at: i.publishedAt ?? i.savedAt ?? "" })) };
}

/** Notices and pages go to the trash, templates are deleted for good. null when done, else the server's sentence. */
export async function deleteManageKind(kind: ManageKind, ids: string[]): Promise<string | null> {
  const r = await api("DELETE", `/api/manage/${MANAGE_KIND_PATH[kind]}`, { ids });
  return r.ok ? null : r.error ?? "지우지 못했어요.";
}

// ---- 댓글 관리·휴지통 (#266, 8-13: /api/manage/comments) · 댓글 모음 (#263, 8-5: /api/me/comments) ----

export type ManageCommentRow = { id: string; postId: string; postTitle: string; reply: boolean; userId: string; text: string; at: string; replyCount: number; /** 문장 의견이면 고른 문장, 댓글이면 null (#622). */ quote: string | null };
export type ManageCommentView = "all" | "comment" | "reply" | "opinion";
export type ManageCommentList = { items: ManageCommentRow[]; total: number; page: number; pageSize: number };
type ServerManageComment = { id: string; postId: string; postTitle: string; parentId: string | null; userId: string; nickname: string | null; text: string; at: string; replyCount: number; quote: string | null };

/** One page (20) of comments and 문장 의견 on my posts, or of my comment trash. q searches the text. */
export async function loadManageComments(trash: boolean, view: ManageCommentView, q: string, page: number): Promise<ManageCommentList | { error: string }> {
  const params = new URLSearchParams({ trash: String(trash), view, page: String(page) });
  if (q.trim()) params.set("q", q.trim());
  const r = await api<{ items: ServerManageComment[]; total: number; page: number; pageSize: number }>("GET", `/api/manage/comments?${params}`);
  if (!r.ok) return { error: r.error ?? "댓글을 불러오지 못했어요." };
  return {
    ...r.data,
    items: r.data.items.map((c) => {
      knowUser(c.userId, c.nickname);
      return { id: c.id, postId: c.postId, postTitle: c.postTitle, reply: c.parentId !== null, userId: screenUser(c.userId), text: c.text, at: c.at, replyCount: c.replyCount, quote: c.quote };
    }),
  };
}

/** 휴지통으로 · 복구 · 영구 삭제 → null when done, else the server's sentence. */
export async function changeManageComments(action: "trash" | "restore" | "delete", ids: string[]): Promise<string | null> {
  const r = action === "delete" ? await api("DELETE", "/api/manage/comments", { ids }) : await api("POST", `/api/manage/comments/${action}`, { ids });
  return r.ok ? null : r.error ?? "바꾸지 못했어요.";
}

export type MyPostCommentRow = { id: string; postId: string; postTitle: string; userId: string; text: string; at: string };
/** 댓글 모음: others' comments on my posts, newest first, 20 a page. */
export async function loadMyPostComments(cursor: string | null): Promise<{ items: MyPostCommentRow[]; nextCursor: string | null } | { error: string }> {
  type Item = { id: string; postId: string; postTitle: string; userId: string; nickname: string | null; text: string; at: string };
  const r = await api<Item[]>("GET", `/api/me/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
  if (!r.ok) return { error: r.error ?? "댓글을 불러오지 못했어요." };
  return {
    items: r.data.map((c) => { knowUser(c.userId, c.nickname); return { id: c.id, postId: c.postId, postTitle: c.postTitle, userId: screenUser(c.userId), text: c.text, at: c.at }; }),
    nextCursor: r.nextCursor ?? null,
  };
}

// ---- 팀블로그 (/api/blog/members, /api/me/teams, 8-13) ----

export type TeamRole = "owner" | "manager" | "editor";
export type TeamMember = { userId: string; nickname: string | null; loginId: string | null; role: TeamRole; status: "invited" | "active"; posts: number; invitedAt: string | null; joinedAt: string | null };
export type MyTeam = { blogId: string; title: string | null; ownerNickname: string | null; role: "manager" | "editor"; status: "invited" | "active"; invitedAt: string; joinedAt: string | null };
type Fail = { error: string };

/** My blog's team: the owner first, then active members, then invitations. */
export async function loadTeam(): Promise<TeamMember[] | Fail> {
  const r = await api<TeamMember[]>("GET", "/api/blog/members");
  if (!r.ok) return { error: r.error ?? "팀원을 불러오지 못했어요." };
  for (const m of r.data) knowUser(m.userId, m.nickname);
  return r.data;
}
/** 초대하기 by 아이디. Returns the server's sentence on failure (없는 아이디, 나 자신, 이미 초대), else null. */
export async function inviteMember(loginId: string, role: "manager" | "editor"): Promise<string | null> {
  const r = await api("POST", "/api/blog/members/invite", { loginId, role });
  return r.ok ? null : r.error ?? "초대하지 못했어요.";
}
export async function setMemberRole(userId: string, role: "manager" | "editor"): Promise<string | null> {
  const r = await api("PATCH", `/api/blog/members/${encodeURIComponent(userId)}`, { role });
  return r.ok ? null : r.error ?? "권한을 바꾸지 못했어요.";
}
/** 내보내기 a member or cancel an invitation. */
export async function removeMember(userId: string): Promise<string | null> {
  const r = await api("DELETE", `/api/blog/members/${encodeURIComponent(userId)}`);
  return r.ok ? null : r.error ?? "팀원을 내보내지 못했어요.";
}
/** Teams that invited me or that I joined (invitations first). */
export async function loadMyTeams(): Promise<MyTeam[] | Fail> {
  const r = await api<MyTeam[]>("GET", "/api/me/teams");
  return r.ok ? r.data : { error: r.error ?? "받은 초대를 불러오지 못했어요." };
}
/** 수락 an invitation, or 거절 it / 나가기 a team (the same DELETE). */
export async function answerTeam(blogId: string, accept: boolean): Promise<string | null> {
  const path = `/api/me/teams/${encodeURIComponent(blogId)}`;
  const r = accept ? await api("POST", `${path}/accept`) : await api("DELETE", path);
  return r.ok ? null : r.error ?? "처리하지 못했어요.";
}

// ---- 링크 카드 (POST /api/link-preview, #342, 2-7) ----

export type LinkPreviewData = { title: string | null; description: string | null; image: string | null; siteName: string | null };
/** The card the server read for an address, or null when it could not (blocked, timeout, not HTML) or the call failed. */
export async function loadLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const r = await api<LinkPreviewData | { status: "unavailable" }>("POST", "/api/link-preview", { url });
  if (!r.ok || "status" in r.data) return null;
  return r.data;
}
