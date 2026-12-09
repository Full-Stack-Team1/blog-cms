// The signed-in account, my posts and their comments from the server (button_action.md 8절 서버 연결).
// The blog screens still read the shapes in dummy/blog.ts, so the server's answers are put into those same lists:
// my dummy posts are replaced by my real posts, and comments of real posts come from the server. Screens that are not
// connected yet (피드·이웃·통계 …) keep their dummy data. `useServerData()` re-renders a screen when this data changes.
import { useSyncExternalStore } from "react";
import { COMMENTS, ME, POSTS, USERS, type BlogComment, type BlogPost } from "@/dummy/blog";
import { api } from "@/utils/api";

export type SignedIn = { id: string; email: string; loginId: string | null; nickname: string | null; role: "user" | "admin"; theme: "light" | "dark" };
type Node = { type: string; text?: string; content?: Node[] };
type ServerPost = { id: string; authorId: string; title: string; doc: Node; visibility: string; tags: string[]; publishedAt: string };
type ListItem = { id: string; title: string; excerpt: string; visibility: string; publishedAt: string };
type ServerComment = { id: string; postId: string; parentId: string | null; author: { id: string; nickname: string | null } | null; text: string; createdAt: string; deleted: boolean; replies?: ServerComment[] };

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
export const myName = () => me?.nickname ?? me?.loginId ?? "나";

/** A user other than me, so useUser() finds their name. */
export function knowUser(id: string, nickname: string | null) {
  if (id === me?.id || USERS[id]) return;
  const name = nickname ?? "알 수 없음";
  USERS[id] = { id, name, blogTitle: `${name}님의 블로그`, avatar: USERS[ME].avatar, intro: "" };
}
/** Server user id → the id the screens use (ME for me). */
export const screenUser = (id: string) => (id === me?.id ? ME : id);
/** The screens' id → the server's (ME is my real id). */
export const serverUser = (id: string) => (id === ME ? me?.id ?? ME : id);
/** Tells screens reading the dummy lists to draw again. */
export const touch = () => changed();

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

/** GET /api/me. false when signed out (401). */
export async function loadSession(): Promise<boolean> {
  const r = await api<SignedIn>("GET", "/api/me");
  me = r.ok ? r.data : null;
  if (me) {
    USERS[ME] = { ...USERS[ME], name: myName(), blogTitle: `${myName()}님의 블로그` };
    await loadMyPosts();
  }
  changed();
  return me !== null;
}

/** My blog: my dummy posts go, my real posts (newest first) take their place. */
export async function loadMyPosts(): Promise<void> {
  if (!me) return;
  const r = await api<ListItem[]>("GET", `/api/blogs/${me.id}/posts`);
  if (!r.ok) return;
  for (let i = POSTS.length - 1; i >= 0; i -= 1) if (POSTS[i].userId === ME && !isServerId(POSTS[i].id)) POSTS.splice(i, 1);
  for (const item of [...r.data].reverse()) {
    const known = POSTS.find((p) => p.id === item.id);
    putPost(toPost(item.id, ME, item.title, known?.body.length ? known.body : [item.excerpt], item.visibility, item.publishedAt));
  }
  changed();
}

/** One post with its whole text (GET /api/posts/:id). false when it is missing or not readable. */
export async function loadPost(id: string): Promise<boolean> {
  const r = await api<ServerPost>("GET", `/api/posts/${encodeURIComponent(id)}`);
  if (!r.ok) return false;
  const p = r.data;
  if (p.authorId !== me?.id) knowUser(p.authorId, null);
  putPost(toPost(p.id, screenUser(p.authorId), p.title, paragraphs(p.doc), p.visibility, p.publishedAt));
  changed();
  return true;
}

function toComment(c: ServerComment): BlogComment {
  if (c.author) knowUser(c.author.id, c.author.nickname);
  return {
    id: c.id, postId: c.postId, userId: c.author ? screenUser(c.author.id) : ME, text: c.deleted ? "삭제된 댓글이에요." : c.text,
    at: c.createdAt, likes: 0, replies: (c.replies ?? []).map(toComment),
  };
}

/** Comments of a real post (GET /api/posts/:id/comments), replacing what the list had for it. */
export async function loadComments(postId: string): Promise<void> {
  const r = await api<ServerComment[]>("GET", `/api/posts/${encodeURIComponent(postId)}/comments`);
  if (!r.ok) return;
  for (let i = COMMENTS.length - 1; i >= 0; i -= 1) if (COMMENTS[i].postId === postId) COMMENTS.splice(i, 1);
  COMMENTS.push(...r.data.map(toComment));
  changed();
}

/** POST /api/posts/:id/comments, then the list again. Returns the server's sentence when it fails. */
export async function addComment(postId: string, text: string, parentId: string | null = null): Promise<string | null> {
  const r = await api("POST", `/api/posts/${encodeURIComponent(postId)}/comments`, { text, ...(parentId ? { parentId } : {}) });
  if (!r.ok) return r.error ?? "댓글을 남기지 못했어요.";
  await loadComments(postId);
  return null;
}

/** 발행: a draft first (POST /api/posts/drafts), then publish it. Returns the new post id, or the server's sentence. */
export async function publishPost(title: string, doc: Node, visibility: "public" | "private", tags: string[]): Promise<{ id: string } | { error: string }> {
  const draft = await api<{ id: string }>("POST", "/api/posts/drafts", { title, doc });
  if (!draft.ok) return { error: draft.error ?? "저장하지 못했어요." };
  const done = await api("POST", `/api/posts/${draft.data.id}/publish`, { title, doc, visibility, tags }, { "If-Match": String(draft.revision ?? 1) });
  if (!done.ok) return { error: done.error ?? "발행하지 못했어요." };
  await loadPost(draft.data.id);
  return { id: draft.data.id };
}

/** DELETE /api/session (always 200). */
export async function signOut(): Promise<void> {
  await api("DELETE", "/api/session");
  me = null;
  changed();
}
