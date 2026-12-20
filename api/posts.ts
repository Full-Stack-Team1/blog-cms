// 글·임시저장 (button_action.md 0-1 본문 형식, 1-1·1-2·1-4 임시저장). Types only.
// 본문은 TipTap 문서 JSON이다(과제 명세 (1)-필수2, 공동작업규칙 1절에서 TipTap으로 결정).

import type { CategoryNotice } from "./categories";

/** A TipTap mark on text (bold, link, textStyle, ...). The server accepts only the marks in button_action.md 0-1. */
export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

/** A TipTap node. Block nodes have `content`; a text node has `text` and `marks`. */
export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

/**
 * POST /api/link-preview { url } → data (#342, 2-7): what an oglink card shows. Text only; image is an http(s) address
 * or null. When the page cannot be read (blocked address, timeout, not HTML), data is LinkPreviewUnavailable instead.
 */
export interface LinkPreview {
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

export interface LinkPreviewUnavailable {
  status: "unavailable";
}

export interface TipTapDoc {
  type: "doc";
  content: TipTapNode[];
}

/** POST /api/posts/drafts and PUT /api/posts/drafts/:id body. */
export interface PostDocumentBody {
  title: string;
  doc: TipTapDoc;
}

/**
 * 글 종류 (8-13, #317), set once when a draft is first saved and never changed. post: a blog post. page: published like a
 * post, read by the same rules, but kept out of the blog list·tags·category counts·글 관리 (페이지 관리 only); no category,
 * tags or 공지. template (서식): never published, only saved, listed in 서식 관리 only. 공지 is not a kind: a post with isNotice.
 */
export type PostKind = "post" | "page" | "template";

/** POST /api/posts/drafts body: kind only here (default post). PUT /api/posts/drafts/:id refuses kind. */
export interface DraftCreateBody extends PostDocumentBody {
  kind?: PostKind;
}

/** POST /api/posts/drafts (201, revision 1) and PUT /api/posts/drafts/:id (revision + 1) → data. */
export interface DraftSaved {
  id: string;
  /** When it was saved (ISO 8601 UTC); the screen shows it as "자동저장 오후 HH:MM". */
  savedAt: string;
}

/** ?sort= of GET /api/posts/drafts. latest (default): newest save first. */
export type DraftSort = "latest" | "oldest";

/** One row of GET /api/posts/drafts?sort=&cursor= → data (array; nextCursor comes with it). */
export interface DraftListItem {
  id: string;
  title: string;
  savedAt: string;
  /** post or page; templates are in GET /api/manage/templates only (#317). */
  kind: Exclude<PostKind, "template">;
  /** 예약 발행 시각 (#318), or null when not scheduled. */
  publishAt: string | null;
}

/** GET /api/posts/drafts/count → data. */
export interface DraftCount {
  count: number;
}

/** ?sort= of GET /api/tags and GET /api/blogs/:userId/tags. popular (default): most posts first. */
export type TagSort = "popular" | "name";

/** One row of GET /api/tags and GET /api/blogs/:userId/tags → data (array, at most 100). */
export interface TagCount {
  tag: string;
  /** Published, not deleted posts with this tag (public ones only on someone else's blog). */
  count: number;
}

/** GET /api/posts/drafts/:id → data (revision comes with it, for the next If-Match). */
export interface Draft {
  id: string;
  title: string;
  doc: TipTapDoc;
  savedAt: string;
  /** A template (서식) loads here too: the editor copies its doc into a new draft (#317). */
  kind: PostKind;
  /** 예약 발행 시각 (#318), or null. */
  publishAt: string | null;
}

// 글 발행·읽기·고치기·지우기 (button_action.md 1-3, 8-1, 8-4, #75).

/**
 * 공개 범위 (8-1). neighbor: readers who added the author as a neighbour; mutual: only when both added each other (#245).
 * protected (보호, #254): a password opens it — others see the title only until POST /api/posts/:id/unlock. The DB keeps a
 * protected post as private with a bcrypt hash; the password itself is never in any answer.
 */
export type PostVisibility = "public" | "neighbor" | "mutual" | "private" | "protected";

/** The checkboxes of the publish dialog (댓글·공감·검색·블로그/카페 공유·외부 공유). */
export interface PostOptions {
  comment: boolean;
  like: boolean;
  search: boolean;
  share: boolean;
  external: boolean;
}

/**
 * GET /api/posts/publish-defaults → data (#341, 1-3 "이 설정을 기본값으로 유지"): what the publish dialog starts with.
 * Saved by publishing with keepDefault: true. Never saved: visibility follows 콘텐츠 설정 "기본 글 상태" (공개 → public,
 * 비공개 → private, 보호 → protected), the rest is no category, no topic, every option on. A saved category that was
 * deleted since comes back as null. 보호 is never saved as a default (a password is per post).
 */
export interface PublishDefaults {
  categoryId: string | null;
  visibility: PostVisibility;
  options: PostOptions;
  topic: string | null;
}

/** PATCH /api/posts/:id body: the whole post as the editor and the publish dialog hold it. */
export interface PostEditBody extends PostDocumentBody {
  /** One of my categories, or null for none. */
  categoryId?: string | null;
  /** null when "주제 선택 안 함". */
  topic?: string | null;
  visibility: PostVisibility;
  options?: PostOptions;
  tags?: string[];
  isNotice?: boolean;
  /** The <id> of one photo:<id> in doc. null: the first photo of doc, or none. */
  coverPhotoId?: string | null;
  /** "이 설정을 기본값으로 유지" (#341): publishing (or scheduling) a post with true saves this publish's category, topic, visibility (not 보호) and options as the defaults. Ignored by PATCH /:id. */
  keepDefault?: boolean;
  /**
   * 보호 글 비밀번호 (#254), only with visibility "protected": 4–30 characters, spaces count. Publishing a protected post
   * needs it; editing one that is already protected may leave it out to keep the old password.
   */
  password?: string;
}

/**
 * POST /api/posts/:id/publish body. publishAt (#318): an ISO 8601 time from 5 minutes to 1 year ahead schedules the post —
 * it stays a draft with every field saved, and the scheduled job publishes it then (published_at = publishAt). null or
 * left out publishes now. Sending publish again changes or clears the schedule; DELETE /api/posts/:id/schedule cancels it.
 */
export interface PublishBody extends PostEditBody {
  publishAt?: string | null;
}

/** POST /api/posts/:id/publish and PATCH /api/posts/:id → data (the next revision comes with it). */
export interface PostSaved {
  id: string;
  /** Where the screen goes next. /blog/p/<id> until slugs exist. */
  url: string;
  /** Publishing only: the scheduled time (#318), or null when published now. */
  publishAt?: string | null;
}

/** GET /api/posts/:id (and ?for=edit, which also gives revision) → data. */
export interface Post {
  id: string;
  authorId: string;
  title: string;
  doc: TipTapDoc;
  categoryId: string | null;
  topic: string | null;
  visibility: PostVisibility;
  options: PostOptions;
  tags: string[];
  isNotice: boolean;
  coverPhotoId: string | null;
  /** ISO 8601 UTC with milliseconds (YYYY-MM-DDTHH:MM:SS.sssZ). */
  publishedAt: string;
  updatedAt: string;
  /** 글 주소 낱말(0032: 제목 + id 앞 8자). 화면은 /blog/p/<slug>로 잇고 주소창도 이것으로 바꾼다(명세 (3)-필수2). */
  slug: string | null;
  /**
   * The uploaded width and height of the body's photos, by photo id (#624), so the screen can keep each photo's place
   * before it arrives. A photo whose size is not known is left out; image.width in doc is still the size to show it at.
   */
  photoSizes?: Record<string, PhotoSize>;
  /** Only with ?for=edit: the post was made private by an admin (#190), so the editor must not offer "공개". */
  adminLocked?: boolean;
  /** Author only, until confirmed: an admin deleted this post's category (DELETE /api/posts/:id/category-notice). */
  categoryNotice?: CategoryNotice;
}

/** Pixels of the stored picture. */
export interface PhotoSize { width: number; height: number }

/**
 * GET /api/posts/:id → data when someone else opens a protected post (#254): no body until POST /api/posts/:id/unlock
 * with the right password, which answers the whole Post.
 */
export interface ProtectedPostPreview {
  id: string;
  authorId: string;
  title: string;
  visibility: "protected";
  protected: true;
  publishedAt: string;
}

/** POST /api/posts/:id/unlock body (#254). Needs sign-in; 10 tries a minute per user. */
export interface UnlockPostBody {
  password: string;
}

/**
 * 수정 이력 (#332, 명세 (1)-선택2), the author's only (anyone else gets 404). Each edit of a published post keeps the
 * title and body it had before; revision is the post's revision at that time. The 50 newest are kept per post.
 * GET /api/posts/:id/revisions → data: PostRevisionItem[] newest first. GET /api/posts/:id/revisions/:rev → data: PostRevision.
 * POST /api/posts/:id/revisions/:rev/restore (If-Match = the post's revision, Idempotency-Key) → data: PostSaved, the
 * post's title and body become that revision's, and the replaced ones become a revision too.
 */
export interface PostRevisionItem {
  revision: number;
  title: string;
  createdAt: string;
}

export interface PostRevision extends PostRevisionItem {
  doc: TipTapDoc;
}

/** DELETE /api/posts body: 1–100 of my published posts, moved to the trash together. */
export interface DeletePostsBody {
  ids: string[];
}

// 블로그 글 목록·글 관리 목록·일괄 변경 (button_action.md 8-1, 8-5, 8-13, #76).

/** ?sort= of the post lists: latest (default, newest publish first) or oldest. */
export type PostSort = "latest" | "oldest";

/** One row of GET /api/blogs/:userId/posts → data (array; nextCursor comes with it). */
export interface BlogPostListItem {
  id: string;
  title: string;
  /** The first 150 characters of the post's plain text (card view "내용 3줄"). */
  excerpt: string;
  categoryId: string | null;
  coverPhotoId: string | null;
  isNotice: boolean;
  visibility: PostVisibility;
  publishedAt: string;
  /** 글 주소 낱말(0032: 제목 + id 앞 8자). 화면은 /blog/p/<slug>로 잇는다(명세 (3)-필수2). 아직 발행 전이면 null. */
  slug: string | null;
}

/** ?state= of GET /api/manage/posts. */
/** scheduled (#318): my scheduled drafts, soonest first; all is published posts only. */
export type ManagePostState = "all" | PostVisibility | "scheduled";
/** ?field= of GET /api/manage/posts: what ?q= searches. */
export type ManageSearchField = "title" | "content" | "tag";

/** One row of GET /api/manage/posts. */
export interface ManagePostItem {
  id: string;
  title: string;
  categoryId: string | null;
  visibility: PostVisibility;
  /** For a scheduled row (state=scheduled, #318) this is null and publishAt is set. */
  publishedAt: string | null;
  /** 예약 발행 시각 (#318), only on state=scheduled rows; null otherwise. */
  publishAt: string | null;
  /** Made private by an admin (#190): the author cannot make it public; the row shows a lock. */
  adminLocked: boolean;
  /** 글 주소 낱말(0032: 제목 + id 앞 8자). 화면은 /blog/p/<slug>로 잇는다(명세 (3)-필수2). 아직 발행 전이면 null. */
  slug: string | null;
}

/** GET /api/manage/posts → data. Pages are numbered from 1; total counts every match, not just this page. */
export interface ManagePostPage {
  items: ManagePostItem[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 공지 관리·페이지 관리·서식 관리 (8-13, #317), ?page=&q= (title, 100 characters). GET /api/manage/notices and
 * /api/manage/pages → ManagePostPage (newest publish first); GET /api/manage/templates → ManageTemplatePage (newest save
 * first). DELETE the same address { ids } (1–100): notices·pages go to the trash like DELETE /api/posts, templates are
 * deleted for good like a draft. Any id that is not one of mine of that kind: nothing changes, 404.
 */
export interface ManageTemplateItem {
  id: string;
  title: string;
  savedAt: string;
}

export interface ManageTemplatePage {
  items: ManageTemplateItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** PATCH /api/posts/bulk body: 1–100 of my published posts, and at least one of the two changes. */
export interface BulkPostsBody {
  ids: string[];
  visibility?: PostVisibility;
  /** One of my categories, or null for none. */
  categoryId?: string | null;
}

/** PATCH /api/posts/bulk → data. */
export interface BulkPostsResult {
  count: number;
}

/** 글 휴지통 (약관 제9조, GET /api/manage/trash?page=&q=): one deleted post of mine. notice = a post with isNotice. */
export interface PostTrashItem {
  id: string;
  title: string;
  kind: "post" | "notice" | "page";
  /** When it was deleted (ISO 8601 UTC). */
  deletedAt: string;
  /** When it is removed for good: deletedAt + 30 days. */
  purgeAt: string;
}

/** GET /api/manage/trash → data. Newest deletion first, 20 a page. */
export interface PostTrashPage {
  items: PostTrashItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** GET /api/manage/trash/:id → data: one deleted post of mine with its body, to read before restoring it. 404 when it is not in my trash. */
export interface PostTrashDetail extends PostTrashItem {
  doc: TipTapDoc;
}

/** POST /api/manage/trash/restore { ids } (1–100) → data. Any id not in my trash: nothing changes, 404. */
export interface PostTrashRestored {
  restored: number;
}

/** DELETE /api/manage/trash { ids } (1–100) → data: removed for good, cannot be undone. Any id not in my trash: nothing changes, 404. */
export interface PostTrashPurged {
  purged: number;
}
