// 스팸 필터 (button_action.md 8-13 스팸필터 4칸, 8-15 차단할 단어·사용자·차단된 글목록, 서버 #375 api/comments.ts SpamFilters).
// GET /api/blog/spam-filters로 네 칸을 읽고, PUT /api/blog/spam-filters로 네 칸을 통째로 저장한다. 8-15 "차단할 단어"는 body,
// "차단할 사용자"는 name 칸이다. 차단된 글목록은 GET /api/blog/blocked?page=. vite dev(서버 없음)는 아무것도 읽거나 저장하지 않는다.
import { useEffect } from "react";
import { api } from "./api";
import { usesLocalAuth } from "./local-auth";

export type SpamField = "ip" | "site" | "body" | "name";
export type SpamFilters = Record<SpamField, string[]>;
export const EMPTY_FILTERS: SpamFilters = { ip: [], site: [], body: [], name: [] };
export const SPAM_FIELD_LABEL: Record<SpamField, string> = { ip: "IP", site: "사이트", body: "본문", name: "이름" };

/** 차단된 글목록 한 줄 (서버 BlockedComment). */
export type BlockedComment = {
  id: string;
  postId: string;
  postTitle: string;
  parentId: string | null;
  userId: string;
  nickname: string | null;
  text: string;
  at: string;
  deletedAt: string | null;
  replyCount: number;
  /** 문장 의견이면 고른 문장, 댓글이면 null (#622). */
  quote: string | null;
  spam: SpamField[];
};
export type BlockedPage = { items: BlockedComment[]; total: number; page: number; pageSize: number };

/** 쉼표로 나눈 칸 → 목록: 앞뒤 공백·빈 값·같은 값(대소문자 무시)을 뺀다(서버 검사와 같다). */
export function splitList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(",")) {
    const v = raw.trim();
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
  }
  return out;
}
export const joinList = (list: string[]) => list.join(", ");

/** 저장된 네 칸으로 화면을 한 번 채운다(서버 모드만). */
export function useSpamFilters(fill: (f: SpamFilters) => void) {
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void loadSpamFilters().then((f) => {
      if (live && f) fill(f);
    });
    return () => {
      live = false;
    };
    // fill only sets this screen's state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export async function loadSpamFilters(): Promise<SpamFilters | null> {
  if (usesLocalAuth()) return null;
  const r = await api<SpamFilters>("GET", "/api/blog/spam-filters");
  return r.ok && r.data ? r.data : null;
}

/** 네 칸을 통째로 저장. 실패하면 서버 문구(잘못된 IP·길이·100개 초과), 성공하면 null. vite dev는 저장하지 않는다. */
export async function saveSpamFilters(filters: SpamFilters): Promise<string | null> {
  if (usesLocalAuth()) return null;
  const r = await api<SpamFilters>("PUT", "/api/blog/spam-filters", filters);
  return r.ok ? null : r.fields[0]?.message ?? r.error ?? "스팸필터를 저장하지 못했어요.";
}

export async function loadBlockedComments(page: number): Promise<{ ok: true; data: BlockedPage } | { ok: false; error: string }> {
  if (usesLocalAuth()) return { ok: true, data: { items: [], total: 0, page, pageSize: 20 } };
  const r = await api<BlockedPage>("GET", `/api/blog/blocked?page=${page}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "차단된 글목록을 불러오지 못했어요." };
}
