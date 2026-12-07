// Inputs and paging of the 임시저장 API (button_action.md 1-4) and the inputs and answers of publishing, reading,
// editing and deleting a post (1-3, 8-1, 8-4, #75). No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { DraftListItem, DraftSort, Post, PostOptions, PostVisibility, TipTapDoc, TipTapNode } from "@api/posts";
import { encodeCursor } from "../http/cursor";
import { ApiError } from "../http/errors";
import { PostDocument } from "./post-document";
import { Tags } from "./tags-schema";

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

export interface DraftRow {
  id: string;
  title: string;
  updated_at: string;
}

/** Rows are fetched one past the page; that extra row only tells whether there is a next page. */
export function toDraftPage(rows: DraftRow[]): { items: DraftListItem[]; nextCursor: string | null } {
  const page = rows.slice(0, DRAFT_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: page.map((row) => ({ id: row.id, title: row.title, savedAt: row.updated_at })),
    nextCursor: rows.length > DRAFT_PAGE_SIZE && last ? encodeCursor({ at: last.updated_at, id: last.id }) : null,
  };
}

// ---- 글 발행·읽기·고치기·지우기 (#75) ----

export const postNotFound = () => new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");
/** The chosen category is not one of mine (never was, or was deleted after the check). */
export const categoryGone = () => new ApiError(400, "VALIDATION_FAILED", "카테고리를 찾을 수 없어요. 카테고리를 다시 골라 주세요.");

/** Posts one DELETE /api/posts may move to the trash. */
export const DELETE_IDS_MAX = 100;
/** posts.topic CHECK. */
export const TOPIC_MAX = 30;

const Id = (what: string) => z.string({ error: `${what} id를 글자로 보내 주세요.` }).regex(/^[A-Za-z0-9_-]{1,64}$/, `${what} id가 올바르지 않습니다.`);

const Visibility = z.string({ error: "공개 범위를 보내 주세요." }).transform((value, ctx): "public" | "private" => {
  if (value === "public" || value === "private") return value;
  ctx.addIssue({ code: "custom", message: value === "neighbor" || value === "mutual" ? "이웃 공개는 아직 지원하지 않습니다." : "공개 범위는 public 또는 private로 보내 주세요." });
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
};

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
export const PostEditBody = z.strictObject(editShape).transform(withCover);

/** POST /api/posts/:id/publish body. A date in publishAt is refused (scheduled publishing waits, 팀장님 2026-12-07). */
export const PublishBody = z
  .strictObject({
    ...editShape,
    publishAt: z.null({ error: "예약 발행은 아직 지원하지 않습니다." }).optional(),
  })
  .transform(({ publishAt: _publishAt, ...body }, ctx) => withCover(body, ctx));

export type PostFields = z.infer<typeof PostEditBody>;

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
}

/**
 * 공개 규칙 (8-1): anyone reads a public post, a private one only its author (others get 404, as if it did not exist).
 * ?for=edit (filling the editor) is the author's only, public or not. `viewer` is null when nobody is signed in.
 */
export function canRead(post: { author_id: string; visibility: PostVisibility }, viewer: string | null, forEdit: boolean): boolean {
  if (viewer !== null && viewer === post.author_id) return true;
  return !forEdit && post.visibility === "public";
}

export function toPost(row: PostRow, tags: string[]): Post {
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    doc: JSON.parse(row.content) as TipTapDoc,
    categoryId: row.category_id,
    topic: row.topic,
    visibility: row.visibility,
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
  };
}
