// 블로그 홈에 운영자가 고른 글 (#434, button_action.md 8-10·10-8). Types only.
// GET /api/home/picks              → HomePicks (누구나; 공개가 아니게 된 글은 빠진다)
// GET /api/admin/home-picks        → AdminHomePicks (관리자만)
// PUT /api/admin/home-picks body PutHomePicksBody → AdminHomePicks (관리자만)
import type { HotTopicPost } from "./home";

export type CollectionKind = "hot" | "focus";

export interface HomeCollection {
  title: string;
  /** FOCUS의 한 줄 설명. 핫토픽 묶음은 "". */
  lead: string;
  posts: HotTopicPost[];
}

export interface HomePicks {
  /** 오늘의 블로그, 고른 순서대로. 고른 것이 없으면 []. */
  featured: HotTopicPost[];
  /** 핫토픽 띠의 앞 페이지들(자동 핫토픽 GET /api/home/hot-topics 앞에 놓는다). 글이 다 빠진 묶음은 없다. */
  hot: HomeCollection[];
  /** FOCUS. 글이 다 빠진 묶음은 없다. */
  focus: HomeCollection[];
}

/** 운영자 화면의 글 한 줄. open: 지금도 공개 글인지(아니면 홈에서 빠져 있다). */
export interface PickedPost {
  id: string;
  title: string;
  authorName: string | null;
  open: boolean;
}

export interface AdminCollection {
  kind: CollectionKind;
  title: string;
  lead: string;
  posts: PickedPost[];
}

export interface AdminHomePicks {
  featured: PickedPost[];
  /** 종류마다 저장한 순서대로. */
  collections: AdminCollection[];
}

export interface PutHomePicksBody {
  /** 공개 글 id, 5개까지 */
  featured: string[];
  /** 종류마다 5묶음까지. 핫토픽 글 1–4개, FOCUS 글 1–5개. title 1–40자, lead 100자까지. */
  collections: { kind: CollectionKind; title: string; lead: string; postIds: string[] }[];
}
