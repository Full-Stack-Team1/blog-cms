// Inputs and paging of the 임시저장 API (button_action.md 1-4) and the inputs and answers of publishing, reading,
// editing and deleting a post (1-3, 8-1, 8-4, #75). No Workers imports, so it is unit-tested.
import { PASSWORD_MAX_BYTES } from "./auth-schema";
import { z } from "zod";
import type {
  BlogPostListItem,
  DraftListItem,
  DraftSort,
  ManagePostItem,
  ManagePostState,
  ManageSearchField,
  Post,
  PostKind,
  ManageTemplateItem,
  PostOptions,
  PublishDefaults,
  PostRevision,
  PostRevisionItem,
  PostSort,
  PostVisibility,
  ProtectedPostPreview,
  TipTapDoc,
  TipTapNode,
} from "@api/posts";
import { cursorParam, encodeCursor, type Cursor } from "../http/cursor";
import { ApiError } from "../http/errors";
import { PostDocument } from "./post-document";
import { Tag, Tags } from "./tags-schema";

/** Drafts per page of the 임시저장 목록. */
export const DRAFT_PAGE_SIZE = 20;

/** ?sort=: latest (default, newest save first) or oldest (과제 명세 (1)-필수1 "정렬"). */
export function parseDraftSort(value: unknown): DraftSort {
  if (value === undefined || value === "latest") return "latest";
  if (value === "oldest") return "oldest";
  throw new ApiError(400, "VALIDATION_FAILED", "정렬(sort)은 latest 또는 oldest로 보내 주세요.");
}

/** A post id in the address. Anything else cannot be a post, so it is answered like a missing one. */
export function parsePostId(value: string, notFound: () => ApiError = draftNotFound): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw notFound();
  return value;
}

export const draftNotFound = () => new ApiError(404, "NOT_FOUND", "임시저장 글을 찾을 수 없습니다.");

// ---- 글 종류: 공지·페이지·서식 (#317) ----

/** 서식 a user may keep (counted apart from drafts). */
export const TEMPLATES_MAX = 50;
export const templatesFull = () => new ApiError(400, "VALIDATION_FAILED", `서식은 ${TEMPLATES_MAX}개까지 저장할 수 있어요.`);
export const templateNotPublished = () => new ApiError(400, "VALIDATION_FAILED", "서식은 발행하지 않아요.");
export const pageFieldsRefused = () => new ApiError(400, "VALIDATION_FAILED", "페이지에는 카테고리·태그·공지를 넣지 않아요.");

/** POST /api/posts/drafts body: the kind is chosen here once (default post). */
export const DraftCreateBody = PostDocument.extend({
  kind: z.enum(["post", "page", "template"], { error: "글 종류(kind)는 post·page·template 중 하나로 보내 주세요." }).default("post"),
});

/** A page is reached from the menu, not the post list: no category, tags or 공지 (#317). */
export function pageRefusal(body: { categoryId: string | null; tags: string[]; isNotice: boolean }): boolean {
  return body.categoryId !== null || body.tags.length > 0 || body.isNotice;
}

export interface TemplateRow {
  id: string;
  title: string;
  updated_at: string;
}
export const toTemplateItem = (row: TemplateRow): ManageTemplateItem => ({ id: row.id, title: row.title, savedAt: row.updated_at });

export interface DraftRow {
  id: string;
  title: string;
  updated_at: string;
  kind: Exclude<PostKind, "template">;
  publish_at: string | null;
}

/** Rows are fetched one past the page; that extra row only tells whether there is a next page. */
export function toDraftPage(rows: DraftRow[]): { items: DraftListItem[]; nextCursor: string | null } {
  const page = rows.slice(0, DRAFT_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map((row) => ({ id: row.id, title: row.title, savedAt: row.updated_at, kind: row.kind, publishAt: row.publish_at })),
    nextCursor: rows.length > DRAFT_PAGE_SIZE && last ? encodeCursor({ at: last.updated_at, id: last.id }) : null,
  };
}

// ---- 글 발행·읽기·고치기·지우기 (#75) ----

export const postNotFound = () => new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");
/** A body photo:<id> is not an image I uploaded (someone else's, missing). 400 like categoryGone, so it does not tell whose it is (#136). */
export const photoGone = () => new ApiError(400, "VALIDATION_FAILED", "사진을 찾을 수 없어요. 다시 올려 주세요.");
/** A body file:<id> is not a file I uploaded (#149); same kind of 400 as photoGone. */
export const fileGone = () => new ApiError(400, "VALIDATION_FAILED", "파일을 찾을 수 없어요. 다시 올려 주세요.");
/** An admin made this post private (#190); the author cannot make it public again. */
export const postLocked = () => new ApiError(403, "FORBIDDEN", "관리자가 비공개로 바꾼 글이라 공개할 수 없어요.");
/** The chosen category is not one of mine (never was, or was deleted after the check). */
export const categoryGone = () => new ApiError(400, "VALIDATION_FAILED", "카테고리를 찾을 수 없어요. 카테고리를 다시 골라 주세요.");

/** Posts one DELETE /api/posts may move to the trash. */
export const DELETE_IDS_MAX = 100;
/** posts.topic CHECK. */
export const TOPIC_MAX = 30;

const Id = (what: string) => z.string({ error: `${what} id를 글자로 보내 주세요.` }).regex(/^[A-Za-z0-9_-]{1,64}$/, `${what} id가 올바르지 않습니다.`);

/** The visibilities the API takes (8-1, #245·#254). protected is stored as private + password_hash (storedVisibility). */
const VISIBILITIES: readonly PostVisibility[] = ["public", "neighbor", "mutual", "private", "protected"];
const isVisibility = (value: string): value is PostVisibility => (VISIBILITIES as readonly string[]).includes(value);

function visibilityMessage(_value: string): string {
  return "공개 범위는 public·neighbor·mutual·private·protected 중 하나로 보내 주세요.";
}

/** posts.visibility for an API visibility: 보호 is a private row with a password hash (#254, 팀장님 결정). */
export const storedVisibility = (visibility: PostVisibility): Exclude<PostVisibility, "protected"> =>
  visibility === "protected" ? "private" : visibility;

/**
 * bcrypt reads only the first PASSWORD_MAX_BYTES (72) bytes, so past that a wrong ending would still match (Korean is 3
 * bytes a letter). Saving refuses a longer password; unlocking treats one as wrong before comparing (#254, 세웅님 리뷰).
 */
export const fitsBcrypt = (password: string) => new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES;

/** 보호 글 비밀번호 length in characters (#254). */
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 30;
const PostPassword = z
  .string({ error: "보호 글 비밀번호를 글자로 보내 주세요." })
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "비밀번호에 쓸 수 없는 글자가 있어요.")
  .refine((value) => [...value].length >= PASSWORD_MIN && [...value].length <= PASSWORD_MAX, `보호 글 비밀번호는 ${PASSWORD_MIN}~${PASSWORD_MAX}자로 정해 주세요.`)
  // bcrypt reads only the first 72 bytes: past that, a wrong ending would still match (Korean is 3 bytes a letter). Same as login (auth-schema.ts).
  .refine(fitsBcrypt, "보호 글 비밀번호가 너무 길어요(한글 24자까지).");

/** The 400 when a post becomes protected without a password (publishing, or editing a post that was not protected). */
export const PASSWORD_NEEDED = "보호 글 비밀번호를 입력해 주세요.";
export const passwordNeeded = () => new ApiError(400, "VALIDATION_FAILED", PASSWORD_NEEDED);
/** POST /api/posts/:id/unlock with a wrong password (#254). */
export const wrongPassword = () => new ApiError(403, "FORBIDDEN", "비밀번호가 틀렸어요.");

/** POST /api/posts/:id/unlock body. Not the 4–30 rule: it is only compared, and a long one is cut before bcrypt runs. */
export const UnlockBody = z.strictObject({
  password: z.string({ error: "비밀번호를 글자로 보내 주세요." }).min(1, "비밀번호를 입력해 주세요.").max(100, "비밀번호가 틀렸어요."),
});

const Visibility = z.string({ error: "공개 범위를 보내 주세요." }).transform((value, ctx): PostVisibility => {
  if (isVisibility(value)) return value;
  ctx.addIssue({ code: "custom", message: visibilityMessage(value) });
  return z.NEVER;
});

const ALL_ON: PostOptions = { comment: true, like: true, search: true, share: true, external: true };
const Options = z.strictObject({
  comment: z.boolean(),
  like: z.boolean(),
  search: z.boolean(),
  share: z.boolean(),
  external: z.boolean(),
});

/** Each photo of a body once, in first-appearance order: the rows of post_media and the ownership check (#136). */
export function uniquePhotoIds(doc: TipTapDoc): string[] {
  return [...new Set(photoIds(doc))];
}

/** Each file:<id> of a body once (file blocks, #149), in first-appearance order. */
export function uniqueFileIds(doc: TipTapDoc): string[] {
  const ids = new Set<string>();
  const visit = (node: TipTapNode) => {
    const src = node.attrs?.src;
    if (node.type === "file" && typeof src === "string" && src.startsWith("file:")) ids.add(src.slice("file:".length));
    node.content?.forEach(visit);
  };
  doc.content.forEach(visit);
  return [...ids];
}

/** The photos and files a body uses: post_media rows and the "all mine" check of saving (#136, #149). */
export const bodyMedia = (doc: TipTapDoc) => ({ photos: uniquePhotoIds(doc), files: uniqueFileIds(doc) });

/**
 * The post_media rows of a body: photo and file ids together, each once. The same id as both photo:X and file:X would
 * otherwise insert one (post_id, media_id) twice and fail the primary key (500); deduplicated, the save reaches the
 * "all mine" check, which answers 400 because one id cannot be both an image and a file (#152 세웅님 리뷰).
 */
export const postMediaIds = ({ photos, files }: { photos: string[]; files: string[] }) => [...new Set([...photos, ...files])];

/** The photo ids of a body (image nodes with src photo:<id>), in the order they appear. */
export function photoIds(doc: TipTapDoc): string[] {
  const ids: string[] = [];
  const visit = (node: TipTapNode) => {
    const src = node.attrs?.src;
    if (node.type === "image" && typeof src === "string" && src.startsWith("photo:")) ids.push(src.slice("photo:".length));
    node.content?.forEach(visit);
  };
  doc.content.forEach(visit);
  return ids;
}

const editShape = {
  ...PostDocument.shape,
  categoryId: Id("카테고리").nullable().default(null),
  topic: z
    .string({ error: "주제를 글자로 보내 주세요." })
    .trim()
    .max(TOPIC_MAX, `주제는 ${TOPIC_MAX}자까지 쓸 수 있어요.`)
    .nullable()
    .default(null)
    .transform((topic) => (topic === "" ? null : topic)),
  visibility: Visibility,
  options: Options.default(ALL_ON),
  tags: Tags.default([]),
  isNotice: z.boolean().default(false),
  coverPhotoId: Id("대표 사진").nullable().default(null),
  keepDefault: z.boolean().optional(),
  password: PostPassword.optional(),
};

/** A password only goes with 보호; publishing 보호 needs one (editing may keep the old one, checked by the route). */
function passwordFits<T extends { visibility: PostVisibility; password?: string }>(body: T, ctx: z.RefinementCtx, publishing: boolean): T {
  if (body.password !== undefined && body.visibility !== "protected") {
    ctx.addIssue({ code: "custom", message: "보호 글이 아니면 비밀번호를 보내지 않아요.", path: ["password"] });
    return z.NEVER;
  }
  if (publishing && body.visibility === "protected" && body.password === undefined) {
    ctx.addIssue({ code: "custom", message: PASSWORD_NEEDED, path: ["password"] });
    return z.NEVER;
  }
  return body;
}

/** Fills coverPhotoId (null: the first photo) and refuses one that is not in the body. */
function withCover<T extends { doc: TipTapDoc; coverPhotoId: string | null }>(body: T, ctx: z.RefinementCtx): T {
  const photos = photoIds(body.doc);
  if (body.coverPhotoId === null) return { ...body, coverPhotoId: photos[0] ?? null };
  if (!photos.includes(body.coverPhotoId)) {
    ctx.addIssue({ code: "custom", message: "대표 사진은 본문에 넣은 사진 중에서 골라 주세요.", path: ["coverPhotoId"] });
    return z.NEVER;
  }
  return body;
}

/** PATCH /api/posts/:id body. */
export const PostEditBody = z.strictObject(editShape).transform((body, ctx) => passwordFits(withCover(body, ctx), ctx, false));

/** POST /api/posts/:id/publish body. publishAt schedules it (#318; the time window is checked by scheduleAt). */
export const PublishBody = z
  .strictObject({
    ...editShape,
    publishAt: z.iso.datetime({ offset: true, error: "예약 시각을 날짜와 시각(ISO 8601)으로 보내 주세요." }).nullable().default(null),
  })
  .transform(({ publishAt, ...body }, ctx) => ({ ...passwordFits(withCover(body, ctx), ctx, true), publishAt }));

export type PostFields = z.infer<typeof PostEditBody>;

// ---- 발행 기본값 (#341) ----

/** A user_publish_defaults row with whether its category is still mine (1/0). */
export interface PublishDefaultsRow {
  category_id: string | null;
  category_ok: number;
  topic: string | null;
  visibility: Exclude<PostVisibility, "protected">;
  options: string;
}

/** 콘텐츠 설정 "기본 글 상태" (blog-settings) as an API visibility. */
export function visibilityOfDefaultState(state: string): PostVisibility {
  if (state === "공개") return "public";
  if (state === "보호") return "protected";
  return "private";
}

/** What the publish dialog starts with: the saved defaults, or the starting values with the 기본 글 상태 visibility. */
export function toPublishDefaults(row: PublishDefaultsRow | null, defaultState: string): PublishDefaults {
  if (!row) return { categoryId: null, visibility: visibilityOfDefaultState(defaultState), options: ALL_ON, topic: null };
  return {
    categoryId: row.category_ok === 1 ? row.category_id : null,
    visibility: row.visibility,
    options: { ...ALL_ON, ...(JSON.parse(row.options) as Partial<PostOptions>) },
    topic: row.topic,
  };
}

// ---- 수정 이력 (#332) ----

/** Revisions kept per post; saving one more drops the oldest in the same batch. */
export const REVISIONS_MAX = 50;
export const revisionNotFound = () => new ApiError(404, "NOT_FOUND", "수정 이력을 찾을 수 없어요.");

/** The :rev of /revisions/:rev: a whole number from 1, else the same 404 as a missing revision. */
export function parseRevisionNumber(value: string): number {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw revisionNotFound();
  return Number(value);
}

export interface RevisionRow {
  revision: number;
  title: string;
  created_at: string;
  doc?: string;
}
export const toRevisionItem = (row: RevisionRow): PostRevisionItem => ({ revision: row.revision, title: row.title, createdAt: row.created_at });
export const toRevision = (row: RevisionRow & { doc: string }): PostRevision => ({ ...toRevisionItem(row), doc: JSON.parse(row.doc) as TipTapDoc });

// ---- 예약 발행 (#318) ----

/** A schedule is from SCHEDULE_MIN_MS to SCHEDULE_MAX_MS ahead (the job runs every 5 minutes). */
export const SCHEDULE_MIN_MS = 5 * 60 * 1000;
export const SCHEDULE_MAX_MS = 365 * 24 * 60 * 60 * 1000;
const scheduleOutOfRange = () => new ApiError(400, "VALIDATION_FAILED", "예약 시각은 5분 뒤부터 1년 안으로 정해 주세요.");
export const scheduleNotFound = () => new ApiError(404, "NOT_FOUND", "예약된 글을 찾을 수 없어요.");

/**
 * The stored form of a publishAt: UTC with milliseconds (the same text as now.toISOString(), so the job compares it as
 * text), or the 400 when it is not 5 minutes to 1 year after now.
 */
export function scheduleAt(publishAt: string, now: number): string {
  const at = Date.parse(publishAt);
  if (!Number.isFinite(at) || at < now + SCHEDULE_MIN_MS || at > now + SCHEDULE_MAX_MS) throw scheduleOutOfRange();
  return new Date(at).toISOString();
}

/** DELETE /api/posts body. The same id twice counts once. */
export const DeletePostsBody = z.strictObject({
  ids: z
    .array(Id("글"), { error: "지울 글 id를 목록으로 보내 주세요." })
    .min(1, "지울 글을 하나 이상 골라 주세요.")
    .max(DELETE_IDS_MAX, `글은 한 번에 ${DELETE_IDS_MAX}개까지 지울 수 있어요.`)
    .transform((ids) => [...new Set(ids)]),
});

/** Where the screen goes after publishing or editing. Slugs come later (최성원 feat/backend-seo-url). */
export const postUrl = (id: string) => `/blog/p/${id}`;

/** A posts row as GET /api/posts/:id reads it. */
export interface PostRow {
  id: string;
  author_id: string;
  title: string;
  content: string;
  category_id: string | null;
  topic: string | null;
  visibility: PostVisibility;
  allow_comment: number;
  allow_like: number;
  allow_search: number;
  allow_share: number;
  allow_external: number;
  is_notice: number;
  cover_photo_id: string | null;
  published_at: string;
  updated_at: string;
  /** 1 when an admin made the post private (#190). */
  admin_locked: number;
  /** 1 when the post has a password (보호, #254). The hash itself is never read for answers. */
  is_protected: number;
  /** 글 주소 낱말 (0032). */
  slug?: string | null;
}

/**
 * The neighbour rows between the viewer and a post's author (8-1, #245), as two 0/1 columns for a query on posts aliased
 * `p`: viewer_follows = the viewer added the author, author_follows = the author added the viewer. Binds: viewer, viewer.
 * neighbors is 0022 (최성원's range), read without a foreign key. A null viewer matches no row, so both are 0.
 */
export const neighborColumns = (p: string) =>
  `EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = ? AND nb.target_id = ${p}.author_id) AS viewer_follows,
   EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = ${p}.author_id AND nb.target_id = ?) AS author_follows`;

/** The neighbour columns of a post row; missing ones (a query that did not read them) count as no neighbour. */
export interface NeighborFlags {
  viewer_follows?: number;
  author_follows?: number;
}

/**
 * 공개 규칙 (8-1, #245): the author reads every post of theirs. Anyone else: public → yes; neighbor → when they added the
 * author; mutual → when both added each other; private → no. Not allowed is 404 as if the post did not exist.
 * ?for=edit (filling the editor) is the author's only. `viewer` is null when nobody is signed in. A caller that did not
 * read the neighbour columns gets "no" for neighbour posts, so forgetting them never shows a post.
 */
export function canRead(
  post: { author_id: string; visibility: PostVisibility } & NeighborFlags,
  viewer: string | null,
  forEdit: boolean,
): boolean {
  if (viewer !== null && viewer === post.author_id) return true;
  if (forEdit || viewer === null) return !forEdit && post.visibility === "public";
  if (post.visibility === "public") return true;
  if (post.visibility === "neighbor") return post.viewer_follows === 1;
  if (post.visibility === "mutual") return post.viewer_follows === 1 && post.author_follows === 1;
  return false;
}

/**
 * The same rule as canRead in SQL, for lists and counts over posts aliased `p`: the viewer may read the post.
 * Binds: readableValues(viewer). With a null viewer only public posts pass (= NULL is never true).
 */
export const readableSql = (p: string) =>
  `(${p}.visibility = 'public' OR ${p}.author_id = ? OR ${neighborReadableSql(p)})`;
export const readableValues = (viewer: string | null) => [viewer, ...neighborReadableValues(viewer)];

/** Only the neighbour half of readableSql: a neighbor or mutual post the viewer may read. Binds: neighborReadableValues. */
export const neighborReadableSql = (p: string) =>
  `((${p}.visibility = 'neighbor' AND EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = ? AND nb.target_id = ${p}.author_id))
    OR (${p}.visibility = 'mutual' AND EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = ? AND nb.target_id = ${p}.author_id)
        AND EXISTS (SELECT 1 FROM neighbors nb WHERE nb.user_id = ${p}.author_id AND nb.target_id = ?)))`;
export const neighborReadableValues = (viewer: string | null) => [viewer, viewer, viewer];

/**
 * A 보호 post others may see the title of (#254): private with a password and not admin-locked (a locked post is plain
 * private). No binds. Only the blog post list, category counts and a protected post's photos use it — never the body.
 */
export const protectedShownSql = (p: string) => `(${p}.visibility = 'private' AND ${p}.password_hash IS NOT NULL AND ${p}.admin_locked = 0)`;

/** readableSql plus protected titles: what a blog post list shows (#254). Binds: readableValues(viewer). */
export const listedSql = (p: string) => `(${readableSql(p)} OR ${protectedShownSql(p)})`;

/** GET /api/posts/:id for someone else on a protected post: the title, no body (#254). */
export function toProtectedPreview(row: Pick<PostRow, "id" | "author_id" | "title" | "published_at">): ProtectedPostPreview {
  return { id: row.id, authorId: row.author_id, title: row.title, visibility: "protected", protected: true, publishedAt: row.published_at };
}

/** `forEdit` adds adminLocked (#190): only the author filling the editor needs it. */
export function toPost(row: PostRow, tags: string[], forEdit = false): Post {
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    doc: JSON.parse(row.content) as TipTapDoc,
    categoryId: row.category_id,
    topic: row.topic,
    visibility: row.is_protected === 1 ? "protected" : row.visibility,
    options: {
      comment: row.allow_comment === 1,
      like: row.allow_like === 1,
      search: row.allow_search === 1,
      share: row.allow_share === 1,
      external: row.allow_external === 1,
    },
    tags,
    isNotice: row.is_notice === 1,
    coverPhotoId: row.cover_photo_id,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    slug: row.slug ?? null,
    ...(forEdit ? { adminLocked: row.admin_locked === 1 } : {}),
  };
}

export type PhotoSizeRow = { id: string; width: number; height: number };

/** The sizes of a post's photos by id (#624); reads post_media, so it needs the post's own id only. */
export const PHOTO_SIZES_SQL = `SELECT m.id, m.width, m.height FROM post_media pm JOIN media m ON m.id = pm.media_id
  WHERE pm.post_id = ? AND m.kind = 'IMAGE' AND m.width IS NOT NULL AND m.height IS NOT NULL`;

/** Put on a post only after the reader is known to be allowed to see it. */
export function withPhotoSizes(post: Post, rows: PhotoSizeRow[]): Post {
  if (!rows.length) return post;
  return { ...post, photoSizes: Object.fromEntries(rows.map(({ id, width, height }) => [id, { width, height }])) };
}

// ---- 블로그 글 목록·글 관리 목록·일괄 변경 (#76) ----

/** Posts per page of both lists. */
export const POST_PAGE_SIZE = 20;
/** Characters of plain text a blog list row carries for the card view. */
export const EXCERPT_LENGTH = 150;
/** Characters of a 글 관리 search. */
export const SEARCH_MAX = 100;
/** Posts one PATCH /api/posts/bulk may change. */
export const BULK_IDS_MAX = 100;

const invalid = (message: string) => new ApiError(400, "VALIDATION_FAILED", message);

/** One query value. Express gives an array for ?a=1&a=2, which no list here accepts. */
function oneValue(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw invalid(`${name}는 한 번만 보내 주세요.`);
  return value;
}

/** ?sort= of the post lists (과제 명세 (1)-필수1 "정렬"): latest (default) or oldest, by publish time. */
export function parsePostSort(value: unknown): PostSort {
  const sort = oneValue(value, "정렬(sort)");
  if (sort === undefined || sort === "latest") return "latest";
  if (sort === "oldest") return "oldest";
  throw invalid("정렬(sort)은 latest 또는 oldest로 보내 주세요.");
}

/** ?category= : a category id; anything else cannot be a category. */
function categoryParam(value: unknown): string | undefined {
  const category = oneValue(value, "카테고리(category)");
  if (category === undefined || category === "") return undefined;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(category)) throw invalid("카테고리 id가 올바르지 않습니다.");
  return category;
}

/** ?tag= : the same cleaning as the tags a post is saved with (#74), so a typed "#여행" finds "여행". */
function tagParam(value: unknown): string | undefined {
  const tag = oneValue(value, "태그(tag)");
  if (tag === undefined || tag === "") return undefined;
  const result = Tag.safeParse(tag);
  if (!result.success) throw invalid(result.error.issues[0]?.message ?? "태그가 올바르지 않습니다.");
  return result.data;
}

export interface BlogPostsQuery {
  category: string | undefined;
  tag: string | undefined;
  sort: PostSort;
  cursor: Cursor | null;
}

/** GET /api/blogs/:userId/posts?category=&tag=&sort=&cursor= */
export function parseBlogPostsQuery(query: Record<string, unknown>): BlogPostsQuery {
  return { category: categoryParam(query.category), tag: tagParam(query.tag), sort: parsePostSort(query.sort), cursor: cursorParam(query.cursor) };
}

export interface ManagePostsQuery {
  state: ManagePostState;
  /** A category id, "none" (no category) or undefined (all). */
  category: string | undefined;
  page: number;
  sort: PostSort;
  field: ManageSearchField;
  q: string | undefined;
}

/** GET /api/manage/posts?state=&category=&page=&sort=&field=&q= */
export function parseManagePostsQuery(query: Record<string, unknown>): ManagePostsQuery {
  const state = oneValue(query.state, "상태(state)") ?? "all";
  if (state !== "all" && state !== "scheduled" && !isVisibility(state)) {
    throw invalid("상태(state)는 all·public·neighbor·mutual·private·protected·scheduled로 보내 주세요.");
  }
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  const field = oneValue(query.field, "검색 칸(field)") ?? "title";
  if (field !== "title" && field !== "content" && field !== "tag") throw invalid("검색 칸(field)은 title·content·tag로 보내 주세요.");
  const qText = oneValue(query.q, "검색어(q)")?.trim();
  if (qText !== undefined && qText.length > SEARCH_MAX) throw invalid(`검색어는 ${SEARCH_MAX}자까지 쓸 수 있어요.`);
  const q = qText === undefined || qText === "" ? undefined : field === "tag" ? tagParam(qText) : qText;
  const categoryText = oneValue(query.category, "카테고리(category)");
  return {
    state,
    category: categoryText === "none" ? "none" : categoryParam(categoryText),
    page: Number(pageText),
    sort: parsePostSort(query.sort),
    field,
    q,
  };
}

/** 공지·페이지·서식 관리 ?page=&q= (#317): the same page and title search rules as 글 관리. */
export interface ManageListQuery {
  page: number;
  q: string | undefined;
}

export function parseManageListQuery(query: Record<string, unknown>): ManageListQuery {
  const pageText = oneValue(query.page, "페이지(page)") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(pageText)) throw invalid("페이지(page)는 1 이상의 숫자로 보내 주세요.");
  const qText = oneValue(query.q, "검색어(q)")?.trim();
  if (qText !== undefined && qText.length > SEARCH_MAX) throw invalid(`검색어는 ${SEARCH_MAX}자까지 쓸 수 있어요.`);
  return { page: Number(pageText), q: qText === undefined || qText === "" ? undefined : qText };
}

/** PATCH /api/posts/bulk body. The same id twice counts once. */
export const BulkPostsBody = z
  .strictObject({
    ids: z
      .array(Id("글"), { error: "바꿀 글 id를 목록으로 보내 주세요." })
      .min(1, "바꿀 글을 하나 이상 골라 주세요.")
      .max(BULK_IDS_MAX, `글은 한 번에 ${BULK_IDS_MAX}개까지 바꿀 수 있어요.`)
      .transform((ids) => [...new Set(ids)]),
    visibility: Visibility.optional(),
    categoryId: Id("카테고리").nullable().optional(),
  })
  .refine((body) => body.visibility !== undefined || body.categoryId !== undefined, "바꿀 공개 범위나 카테고리를 보내 주세요.")
  // 보호 needs a password per post, so not in bulk (#254, 팀장님 제안).
  .refine((body) => body.visibility !== "protected", "보호 글은 일괄 변경으로 바꿀 수 없어요. 글마다 비밀번호를 정해 주세요.");

/** A posts row as the lists read it. */
export interface PostListRow {
  id: string;
  title: string;
  /** The first EXCERPT_LENGTH characters of plain_text, cut by the query. */
  excerpt: string;
  category_id: string | null;
  cover_photo_id: string | null;
  is_notice: number;
  visibility: PostVisibility;
  published_at: string;
  admin_locked: number;
  author_id: string;
  is_protected: number;
  slug: string | null;
}

/**
 * Rows are fetched one past the page; that extra row only tells whether there is a next page. Someone else sees a
 * protected post's title only: no excerpt and no cover photo (#254).
 */
export function toBlogPostPage(rows: PostListRow[], viewer: string | null): { items: BlogPostListItem[]; nextCursor: string | null } {
  const page = rows.slice(0, POST_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map((row) => {
      const locked = row.is_protected === 1 && row.author_id !== viewer;
      return {
      id: row.id,
      title: row.title,
      excerpt: locked ? "" : row.excerpt,
      categoryId: row.category_id,
      coverPhotoId: locked ? null : row.cover_photo_id,
      isNotice: row.is_notice === 1,
      visibility: row.is_protected === 1 ? "protected" : row.visibility,
      publishedAt: row.published_at,
      slug: row.slug,
      };
    }),
    nextCursor: rows.length > POST_PAGE_SIZE && last ? encodeCursor({ at: last.published_at, id: last.id }) : null,
  };
}

export function toManageItem(
  row: Pick<PostListRow, "id" | "title" | "category_id" | "visibility" | "published_at" | "admin_locked" | "is_protected"> & {
    slug?: string | null;
    publish_at?: string | null;
  },
): ManagePostItem {
  return {
    id: row.id, title: row.title, categoryId: row.category_id, publishedAt: row.published_at, publishAt: row.publish_at ?? null,
    visibility: row.is_protected === 1 ? "protected" : row.visibility,
    adminLocked: row.admin_locked === 1,
    slug: row.slug ?? null,
  };
}
