// 글 API, mounted at /api/posts. 임시저장 = posts rows with status='DRAFT' (button_action.md 1-1·1-2·1-4, 0-2).
// Publishing turns the same row into status='PUBLISHED' (1-3, #75); reading, editing and deleting a published post are 8-1·8-4.
// Writes need Idempotency-Key; changing a draft or a post also needs If-Match (its revision). Only the author sees a draft,
// and someone else's draft answers 404 like a missing one (0절 권한). A private post is the author's only (8-1).
import { refuseSanctioned } from "../http/sanctions";
import { Router, type Response } from "express";
import { env } from "cloudflare:workers";
import type { CategoryNotice } from "@api/categories";
import type { BulkPostsResult, Draft, DraftCount, DraftSaved, ManagePostPage, ManageTemplatePage, Post, PostSaved, PublishDefaults } from "@api/posts";
import { optionalUser, requireUser } from "../http/auth";
import { cursorParam } from "../http/cursor";
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { ApiError } from "../http/errors";
import { PostDocument, plainText } from "./post-document";
import {
  DRAFT_PAGE_SIZE,
  DeletePostsBody,
  PostEditBody,
  PublishBody,
  categoryGone,
  bodyMedia,
  fileGone,
  photoGone,
  postLocked,
  draftNotFound,
  parseDraftSort,
  parsePostId,
  postNotFound,
  postUrl,
  toPublishDefaults,
  type PublishDefaultsRow,
  DraftCreateBody,
  TEMPLATES_MAX,
  pageFieldsRefused,
  pageRefusal,
  parseManageListQuery,
  templateNotPublished,
  templatesFull,
  toTemplateItem,
  type TemplateRow,
  REVISIONS_MAX,
  parseRevisionNumber,
  revisionNotFound,
  toRevision,
  toRevisionItem,
  type RevisionRow,
  scheduleAt,
  scheduleNotFound,
  toDraftPage,
  toPost,
  type DraftRow,
  type PostFields,
  type PostRow,
  canRead,
  neighborColumns,
  readableSql,
  readableValues,
  listedSql,
  passwordNeeded,
  storedVisibility,
  toProtectedPreview,
  UnlockBody,
  fitsBcrypt,
  wrongPassword,
  BulkPostsBody,
  EXCERPT_LENGTH,
  POST_PAGE_SIZE,
  parseBlogPostsQuery,
  parseManagePostsQuery,
  toBlogPostPage,
  toManageItem,
  type PostListRow,
  PHOTO_SIZES_SQL,
  withPhotoSizes,
  type PhotoSizeRow,
} from "./posts-schema";
import { MEDIA_OK, mediaNotMine, mediaValues, replaceMediaWrites, type BodyMedia } from "./media";
import { checkPassword, hashPassword } from "./auth-password";
import { replaceTagWrites } from "./tags";
import { parseBlogUserId } from "./tags-schema";
import { withDefaults, type SavedSettings } from "./blog-settings-schema";
import { refuseBanned } from "./moderation";

export const postsRouter = Router();

/** A draft of this user that is still a draft (not published, not deleted). */
const MY_DRAFT = "id = ? AND author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL";

/**
 * 처음 저장: makes the draft row, revision 1, with its kind (#317: post, page or template, never changed later; at most
 * TEMPLATES_MAX templates, checked in the INSERT). Its photos and files go into post_media now (#136, #149), so the clean-up job never
 * deletes a photo a long-kept draft still uses; a photo or file that is not mine makes the INSERT add nothing (400).
 */
postsRouter.post("/drafts", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { title, doc, kind } = parseInput(DraftCreateBody, req.body);
  const media = bodyMedia(doc);
  const saved: DraftSaved = { id: crypto.randomUUID(), savedAt: new Date().toISOString() };
  const write = env.DB.prepare(
    `INSERT INTO posts (id, author_id, title, content, plain_text, status, kind, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ? WHERE ${MEDIA_OK}
       AND (? <> 'template' OR (SELECT count(*) FROM posts WHERE author_id = ? AND kind = 'template' AND deleted_at IS NULL) < ?)`,
  ).bind(
    saved.id, me, title, JSON.stringify(doc), plainText(doc), kind, saved.savedAt, saved.savedAt, ...mediaValues(me, media),
    kind, me, TEMPLATES_MAX,
  );
  if (await saveOnce(res, [...replaceMediaWrites(saved.id, media), write], saved, { status: 201, revision: 1 })) return;
  // The INSERT added nothing when the templates are full, or a photo or file is not mine; say which (#152 review).
  if (kind === "template") {
    const row = await env.DB.prepare("SELECT count(*) AS n FROM posts WHERE author_id = ? AND kind = 'template' AND deleted_at IS NULL")
      .bind(me)
      .first<{ n: number }>();
    if ((row?.n ?? 0) >= TEMPLATES_MAX) throw templatesFull();
  }
  throw (await mediaNotMine(me, media)) === "file" ? fileGone() : photoGone();
});

/** 자동저장·저장: overwrites the same draft when If-Match is its current revision. */
postsRouter.put("/drafts/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const revision = parseIfMatch(req.get("If-Match"));
  const { title, doc } = parseInput(PostDocument, req.body);
  const media = bodyMedia(doc);
  const saved: DraftSaved = { id, savedAt: new Date().toISOString() };
  const write = env.DB.prepare(
    `UPDATE posts SET title = ?, content = ?, plain_text = ?, revision = revision + 1, updated_at = ?
      WHERE ${MY_DRAFT} AND revision = ? AND ${MEDIA_OK}`,
  ).bind(title, JSON.stringify(doc), plainText(doc), saved.savedAt, id, me, revision, ...mediaValues(me, media));
  if (await saveOnce(res, [...replaceMediaWrites(id, media), write], saved, { revision: revision + 1 })) return;
  // Nothing changed: not my draft (404), someone saved first (409 with the revision to reload) or a photo or file is not mine (400).
  const row = await env.DB.prepare(`SELECT revision FROM posts WHERE ${MY_DRAFT}`).bind(id, me).first<{ revision: number }>();
  if (!row) throw draftNotFound();
  if (row.revision !== revision) throw revisionConflict(row.revision);
  const notMine = await mediaNotMine(me, media);
  if (notMine) throw notMine === "photo" ? photoGone() : fileGone();
  throw revisionConflict(row.revision);
});

/** 저장 개수 (1-2): posts and pages; templates are counted in 서식 관리 (#317). */
postsRouter.get("/drafts/count", async (_req, res) => {
  const me = requireUser(res);
  const row = await env.DB.prepare(
    "SELECT count(*) AS n FROM posts WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL AND kind <> 'template'",
  )
    .bind(me)
    .first<{ n: number }>();
  const data: DraftCount = { count: row?.n ?? 0 };
  ok(res, data);
});

/** 임시저장 글 목록 (1-4): newest (latest) or oldest save first, DRAFT_PAGE_SIZE per page. Posts and pages, not templates (#317). */
postsRouter.get("/drafts", async (req, res) => {
  const me = requireUser(res);
  const sort = parseDraftSort(req.query.sort);
  const cursor = cursorParam(req.query.cursor);
  const [cmp, dir] = sort === "latest" ? ["<", "DESC"] : [">", "ASC"];
  const after = cursor ? `AND (updated_at, id) ${cmp} (?, ?)` : "";
  const { results } = await env.DB.prepare(
    `SELECT id, title, updated_at, kind, publish_at FROM posts
      WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL AND kind <> 'template' ${after}
      ORDER BY updated_at ${dir}, id ${dir} LIMIT ?`,
  )
    .bind(...(cursor ? [me, cursor.at, cursor.id] : [me]), DRAFT_PAGE_SIZE + 1)
    .all<DraftRow>();
  const { items, nextCursor } = toDraftPage(results);
  ok(res, items, { nextCursor });
});

/** 불러오기: the whole draft and its revision (the next save sends it as If-Match). */
postsRouter.get("/drafts/:id", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const row = await env.DB.prepare(`SELECT title, content, updated_at, revision, kind, publish_at FROM posts WHERE ${MY_DRAFT}`)
    .bind(id, me)
    .first<{ title: string; content: string; updated_at: string; revision: number; kind: Draft["kind"]; publish_at: string | null }>();
  if (!row) throw draftNotFound();
  const data: Draft = {
    id, title: row.title, doc: JSON.parse(row.content) as Draft["doc"], savedAt: row.updated_at, kind: row.kind, publishAt: row.publish_at,
  };
  ok(res, data, { revision: row.revision });
});

/**
 * 임시저장 글 삭제 (영구). Its post_media rows go in the same batch (#136); a photo no post uses any more is left for the
 * clean-up job (feat/backend-media-cleanup). Someone else's draft deletes nothing: the last DELETE is 0 rows.
 */
postsRouter.delete("/drafts/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id));
  const unbind = env.DB.prepare("DELETE FROM post_media WHERE post_id = ?").bind(id);
  const write = env.DB.prepare(`DELETE FROM posts WHERE ${MY_DRAFT}`).bind(id, me);
  if (!(await saveOnce(res, [unbind, write], null))) throw draftNotFound();
});

/**
 * 예약 취소 (#318): the draft stays, without a schedule. If-Match is its revision. No schedule (or not my draft) is 404,
 * a stale revision 409. The publish_at check is in the same UPDATE, so the job publishing it at that moment wins cleanly.
 */
postsRouter.delete("/:id/schedule", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), scheduleNotFound);
  const revision = parseIfMatch(req.get("If-Match"));
  const write = env.DB.prepare(
    `UPDATE posts SET publish_at = NULL, revision = revision + 1, updated_at = ? WHERE ${MY_DRAFT} AND revision = ? AND publish_at IS NOT NULL`,
  ).bind(new Date().toISOString(), id, me, revision);
  if (await saveOnce(res, [write], null, { revision: revision + 1 })) return;
  const row = await env.DB.prepare(`SELECT revision, publish_at FROM posts WHERE ${MY_DRAFT}`).bind(id, me).first<{ revision: number; publish_at: string | null }>();
  if (!row || row.publish_at === null) throw scheduleNotFound();
  throw revisionConflict(row.revision);
});

// ---- 글 발행·읽기·고치기·지우기 (#75) ----

/** A published post of this user that is not in the trash. */
const MY_POST = "id = ? AND author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL";
/**
 * The chosen category is still one of mine. Part of the last write of publishing and editing, so a category deleted
 * after the request was checked undoes the whole batch instead of leaving a post that points at nothing
 * (the other direction, a post arriving while its category is deleted, is #73's NOT EXISTS on the category save).
 */
const CATEGORY_OK = "(? IS NULL OR EXISTS (SELECT 1 FROM categories WHERE id = ? AND user_id = ?))";

/** The columns publishing and editing set, in the order of fieldValues. */
const FIELD_SET = `title = ?, content = ?, plain_text = ?, visibility = ?, category_id = ?, topic = ?,
  allow_comment = ?, allow_like = ?, allow_search = ?, allow_share = ?, allow_external = ?, is_notice = ?, cover_photo_id = ?,
  password_hash = CASE WHEN ? = 1 THEN password_hash ELSE ? END`;

const flag = (on: boolean) => (on ? 1 : 0);
/** 보호 without a new password keeps the old hash (editing, #254); any other visibility clears it. */
const keepsPassword = (body: PostFields) => body.visibility === "protected" && body.password === undefined;

function fieldValues(body: PostFields): (string | number | null)[] {
  const { options: o } = body;
  return [
    body.title, JSON.stringify(body.doc), plainText(body.doc), storedVisibility(body.visibility), body.categoryId, body.topic,
    flag(o.comment), flag(o.like), flag(o.search), flag(o.share), flag(o.external), flag(body.isNotice), body.coverPhotoId,
    flag(keepsPassword(body)), body.password === undefined ? null : hashPassword(body.password),
  ];
}

/**
 * Why the last write of publishing or editing changed nothing, in this order: not my post in that state (404), another
 * save came first (409 with the revision to reload — the reloaded editor then sees adminLocked), an admin locked it and
 * this save opens it to others — public, neighbor, mutual or protected (403, #190·#245·#254), it stays 보호 without a password
 * but had none (400, #254), the category is not mine any more (400) or a photo or file is not mine (400, #136·#149).
 */
async function whySaveFailed(
  id: string, me: string, status: "DRAFT" | "PUBLISHED", expected: number, categoryId: string | null, media: BodyMedia,
  opens = false,
  keepPassword = false,
): Promise<ApiError> {
  const row = await env.DB.prepare(
    `SELECT revision, admin_locked, password_hash IS NOT NULL AS has_password FROM posts
      WHERE id = ? AND author_id = ? AND status = ? AND deleted_at IS NULL`,
  )
    .bind(id, me, status)
    .first<{ revision: number; admin_locked: number; has_password: number }>();
  if (!row) return postNotFound();
  if (row.revision !== expected) return revisionConflict(row.revision);
  if (opens && row.admin_locked === 1) return postLocked();
  if (keepPassword && row.has_password !== 1) return passwordNeeded();
  if (categoryId !== null) {
    const mine = await env.DB.prepare("SELECT 1 FROM categories WHERE id = ? AND user_id = ?").bind(categoryId, me).first();
    if (!mine) return categoryGone();
  }
  const notMine = await mediaNotMine(me, media);
  if (notMine) return notMine === "photo" ? photoGone() : fileGone();
  return revisionConflict(row.revision);
}

/**
 * The kind rules of publishing and editing (#317): a template is never published, a page takes no category, tags or
 * 공지. The kind never changes after the first save, so reading it first leaves no gap. A missing row is left to the
 * save, which answers 404 as before.
 */
async function refuseByKind(id: string, me: string, body: PostFields, publishing = true): Promise<void> {
  const row = await env.DB.prepare("SELECT kind FROM posts WHERE id = ? AND author_id = ? AND deleted_at IS NULL")
    .bind(id, me)
    .first<{ kind: string }>();
  if (publishing && row?.kind === "template") throw templateNotPublished();
  if (row?.kind === "page" && pageRefusal(body)) throw pageFieldsRefused();
}

/**
 * 발행 (1-3): a draft of mine becomes a published post, with its tags, in one batch. With publishAt (#318) it is
 * scheduled instead: saved, still a draft, published by the scheduled job (scheduled-publish.ts).
 */
postsRouter.post("/:id/publish", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  const id = parsePostId(String(req.params.id), postNotFound);
  const revision = parseIfMatch(req.get("If-Match"));
  const body = parseInput(PublishBody, req.body);
  await refuseByKind(id, me, body);
  await refuseBanned(body.title, plainText(body.doc)); // 금칙어(#436)
  const media = bodyMedia(body.doc);
  // YYYY-MM-DDTHH:MM:SS.sssZ, the same text as strftime('%Y-%m-%dT%H:%M:%fZ'); hasNew of the category list compares it as text.
  const now = new Date().toISOString();
  // 예약 (#318): every field is saved but the post stays a draft until the scheduled job publishes it at publishAt.
  const publishAt = body.publishAt === null ? null : scheduleAt(body.publishAt, Date.parse(now));
  const publish = env.DB.prepare(
    publishAt === null
      ? `UPDATE posts SET ${FIELD_SET}, status = 'PUBLISHED', published_at = ?, publish_at = NULL, revision = revision + 1, updated_at = ?
          WHERE ${MY_DRAFT} AND revision = ? AND ${CATEGORY_OK} AND ${MEDIA_OK}`
      : `UPDATE posts SET ${FIELD_SET}, publish_at = ?, revision = revision + 1, updated_at = ?
          WHERE ${MY_DRAFT} AND revision = ? AND ${CATEGORY_OK} AND ${MEDIA_OK}`,
  ).bind(...fieldValues(body), publishAt ?? now, now, id, me, revision, body.categoryId, body.categoryId, me, ...mediaValues(me, media));
  const saved: PostSaved = { id, url: postUrl(id), publishAt };
  const writes = [...replaceMediaWrites(id, media), ...replaceTagWrites(id, body.tags), ...keepDefaultWrites(id, me, body), publish];
  if (await saveOnce(res, writes, saved, { revision: revision + 1 })) return;
  throw await whySaveFailed(id, me, "DRAFT", revision, body.categoryId, media);
});

/**
 * 일괄 변경 (8-13 [변경 ⌄], and a row's [공개 ⇕] with one id): visibility and/or category of my published posts.
 * Registered before PATCH /:id so "bulk" is never read as a post id. One UPDATE holds both checks — every id is one of
 * my published posts (else nothing changes, 404, like DELETE /api/posts) and the category is mine — so its 0 rows undo
 * the batch. Each changed post's revision goes up, so an editor still holding the old one gets 409 on save.
 * Opening posts to others (public, neighbor or mutual) while one of them is admin-locked changes nothing either (403,
 * #190·#245); a category-only change is fine. Changing the visibility drops a 보호 password (#254); bulk cannot make 보호. A category-only change sends visibility as NULL: coalesce turns it into
 * 'private', else NULL <> 'private' would be NULL and turn the whole condition NULL when a locked post is among the ids.
 */
postsRouter.patch("/bulk", idempotent, async (req, res) => {
  const me = requireUser(res);
  const body = parseInput(BulkPostsBody, req.body);
  const list = JSON.stringify(body.ids);
  // 글 관리(8-13)의 기능이라 글(post)만: 페이지·서식 id가 섞이면 404(세웅님 #340 리뷰 — 페이지에 카테고리가 들어가 지울 수 없게 되던 것).
  const mine = "author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND kind = 'post' AND id IN (SELECT value FROM json_each(?))";
  const setCategory = body.categoryId !== undefined;
  const categoryId = body.categoryId ?? null;
  const change = env.DB.prepare(
    `UPDATE posts SET visibility = coalesce(?, visibility), category_id = CASE WHEN ? THEN ? ELSE category_id END,
        password_hash = CASE WHEN ? IS NULL THEN password_hash END, revision = revision + 1, updated_at = ?
      WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = ? AND ${CATEGORY_OK}
        AND NOT (coalesce(?, 'private') <> 'private' AND EXISTS (SELECT 1 FROM posts WHERE ${mine} AND admin_locked = 1))`,
  ).bind(
    body.visibility ?? null, setCategory ? 1 : 0, categoryId, body.visibility ?? null, new Date().toISOString(),
    me, list, me, list, body.ids.length, categoryId, categoryId, me, body.visibility ?? null, me, list,
  );
  const data: BulkPostsResult = { count: body.ids.length };
  if (await saveOnce(res, [change], data)) return;
  const row = await env.DB.prepare(`SELECT count(*) AS n FROM posts WHERE ${mine}`).bind(me, list).first<{ n: number }>();
  if ((row?.n ?? 0) !== body.ids.length) throw postNotFound();
  if (body.visibility !== undefined && body.visibility !== "private") {
    const locked = await env.DB.prepare(`SELECT 1 FROM posts WHERE ${mine} AND admin_locked = 1`).bind(me, list).first();
    if (locked) throw postLocked();
  }
  throw categoryGone();
});

/**
 * 발행한 글 고치기 (8-4 [수정하기]): the whole post is replaced; published_at stays. An admin-locked post (#190) can be
 * edited while it stays private, but not opened to others — public, neighbor, mutual or protected (403, #245·#254): that
 * check is in the same last UPDATE. 보호 (#254) without a password keeps the old one; a post that had none gets 400.
 */
postsRouter.patch("/:id", idempotent, async (req, res) => {
  const me = requireUser(res);
  await refuseSanctioned(env.DB, me); // 활동정지 (#477)
  const id = parsePostId(String(req.params.id), postNotFound);
  const revision = parseIfMatch(req.get("If-Match"));
  const body = parseInput(PostEditBody, req.body);
  await refuseByKind(id, me, body, false);
  await refuseBanned(body.title, plainText(body.doc)); // 금칙어(#436): 발행한 글 고치기도
  const media = bodyMedia(body.doc);
  const edit = env.DB.prepare(
    `UPDATE posts SET ${FIELD_SET}, revision = revision + 1, updated_at = ?
      WHERE ${MY_POST} AND revision = ? AND ${CATEGORY_OK} AND ${MEDIA_OK} AND NOT (admin_locked = 1 AND ? <> 'private')
        AND NOT (? = 1 AND password_hash IS NULL)`,
  ).bind(
    ...fieldValues(body), new Date().toISOString(), id, me, revision, body.categoryId, body.categoryId, me, ...mediaValues(me, media),
    body.visibility, flag(keepsPassword(body)),
  );
  const saved: PostSaved = { id, url: postUrl(id) };
  const writes = [...replaceMediaWrites(id, media), ...replaceTagWrites(id, body.tags), ...keepRevisionWrites(id, me, revision), edit];
  if (await saveOnce(res, writes, saved, { revision: revision + 1 })) return;
  throw await whySaveFailed(id, me, "PUBLISHED", revision, body.categoryId, media, body.visibility !== "private", keepsPassword(body));
});

// ---- 수정 이력 (#332, 명세 (1)-선택2) ----

/**
 * The post's title and body as they are now become a revision (its current revision number), and revisions past
 * REVISIONS_MAX go. Put them before the edit's last UPDATE: a failed edit (0 rows) undoes them with the batch. Only my
 * published post at that revision is copied, so a stale or foreign edit copies nothing.
 */
function keepRevisionWrites(id: string, me: string, revision: number): D1PreparedStatement[] {
  return [
    env.DB.prepare(
      `INSERT OR IGNORE INTO post_revisions (post_id, revision, title, doc, created_at)
       SELECT id, revision, title, content, ? FROM posts WHERE ${MY_POST} AND revision = ?`,
    ).bind(new Date().toISOString(), id, me, revision),
    env.DB.prepare(
      `DELETE FROM post_revisions WHERE post_id = ?
         AND revision NOT IN (SELECT revision FROM post_revisions WHERE post_id = ? ORDER BY revision DESC LIMIT ?)`,
    ).bind(id, id, REVISIONS_MAX),
  ];
}

/** My published post, else 404 as if it did not exist (8-1): the history is the author's only. */
async function requireMyPost(id: string, me: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT 1 AS x FROM posts WHERE ${MY_POST}`).bind(id, me).first();
  if (!row) throw postNotFound();
}

/** 이력 목록: newest first, no bodies (at most REVISIONS_MAX, so no pages). */
postsRouter.get("/:id/revisions", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  await requireMyPost(id, me);
  const { results } = await env.DB.prepare(
    "SELECT revision, title, created_at FROM post_revisions WHERE post_id = ? ORDER BY revision DESC",
  )
    .bind(id)
    .all<RevisionRow>();
  ok(res, results.map(toRevisionItem));
});

/** 이력 한 판: its title and body. */
postsRouter.get("/:id/revisions/:rev", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  const rev = parseRevisionNumber(String(req.params.rev));
  await requireMyPost(id, me);
  const row = await env.DB.prepare("SELECT revision, title, doc, created_at FROM post_revisions WHERE post_id = ? AND revision = ?")
    .bind(id, rev)
    .first<RevisionRow & { doc: string }>();
  if (!row) throw revisionNotFound();
  ok(res, toRevision(row));
});

/**
 * 되돌리기: the post's title and body become that revision's, and its cover photo one of that revision's photos; the replaced ones are kept as a revision first, so a
 * restore can be undone the same way. Other fields stay. If-Match is the post's revision (409 when stale); a photo or
 * file of that revision that is not mine any more — the clean-up job may have taken one only an old revision used — is 400.
 */
postsRouter.post("/:id/revisions/:rev/restore", idempotent, async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  const rev = parseRevisionNumber(String(req.params.rev));
  const revision = parseIfMatch(req.get("If-Match"));
  await requireMyPost(id, me);
  const old = await env.DB.prepare("SELECT title, doc FROM post_revisions WHERE post_id = ? AND revision = ?")
    .bind(id, rev)
    .first<{ title: string; doc: string }>();
  if (!old) throw revisionNotFound();
  const doc = JSON.parse(old.doc) as Post["doc"];
  const media = bodyMedia(doc);
  const restore = env.DB.prepare(
    // 대표 사진도 그 판에 맞춘다(세웅님 #335 리뷰): 지금 대표가 그 판의 사진이면 그대로, 아니면 그 판의 첫 사진, 없으면 NULL —
    // 발행·고치기의 withCover와 같은 규칙. 안 그러면 post_media에 없는 사진이 대표로 남아 정리 작업(#201)이 지울 수 있다.
    `UPDATE posts SET title = ?, content = ?, plain_text = ?,
        cover_photo_id = CASE WHEN cover_photo_id IN (SELECT value FROM json_each(?)) THEN cover_photo_id ELSE ? END,
        revision = revision + 1, updated_at = ?
      WHERE ${MY_POST} AND revision = ? AND ${MEDIA_OK}`,
  ).bind(
    old.title, old.doc, plainText(doc), JSON.stringify(media.photos), media.photos[0] ?? null, new Date().toISOString(),
    id, me, revision, ...mediaValues(me, media),
  );
  const saved: PostSaved = { id, url: postUrl(id) };
  const writes = [...replaceMediaWrites(id, media), ...keepRevisionWrites(id, me, revision), restore];
  if (await saveOnce(res, writes, saved, { revision: revision + 1 })) return;
  throw await whySaveFailed(id, me, "PUBLISHED", revision, null, media);
});

const POST_COLUMNS = `id, author_id, title, content, category_id, topic, visibility, allow_comment, allow_like, allow_search,
  allow_share, allow_external, is_notice, cover_photo_id, published_at, updated_at, revision, admin_locked,
  password_hash IS NOT NULL AS is_protected, slug`;

// ---- 발행 기본값 (#341, 1-3 "이 설정을 기본값으로 유지") ----

/**
 * keepDefault: true saves this publish's category, topic, visibility and options as my defaults, one row per user, in the
 * publish batch before its last UPDATE (a publish that fails saves nothing). 보호 keeps the saved visibility (public when
 * none): a password is per post. Only a post (kind post) saves: a page has no category or tags (#317).
 */
function keepDefaultWrites(id: string, me: string, body: PostFields): D1PreparedStatement[] {
  if (body.keepDefault !== true) return [];
  const visibility = body.visibility === "protected" ? null : body.visibility;
  return [
    env.DB.prepare(
      `INSERT INTO user_publish_defaults (user_id, category_id, topic, visibility, options, updated_at)
       SELECT ?, ?, ?, coalesce(?, (SELECT visibility FROM user_publish_defaults WHERE user_id = ?), 'public'), ?, ?
        WHERE EXISTS (SELECT 1 FROM posts WHERE id = ? AND author_id = ? AND kind = 'post')
       ON CONFLICT (user_id) DO UPDATE SET category_id = excluded.category_id, topic = excluded.topic,
         visibility = excluded.visibility, options = excluded.options, updated_at = excluded.updated_at`,
    ).bind(me, body.categoryId, body.topic, visibility, me, JSON.stringify(body.options), new Date().toISOString(), id, me),
  ];
}

/**
 * 발행 창을 열 때의 기본값. Registered before GET /:id so "publish-defaults" is never read as a post id. A category
 * deleted since it was saved comes back as null; never saved, visibility follows 콘텐츠 설정 "기본 글 상태".
 */
postsRouter.get("/publish-defaults", async (_req, res) => {
  const me = requireUser(res);
  const [saved, settings] = await env.DB.batch([
    env.DB.prepare(
      `SELECT d.category_id, d.topic, d.visibility, d.options,
              EXISTS (SELECT 1 FROM categories c WHERE c.id = d.category_id AND c.user_id = d.user_id) AS category_ok
         FROM user_publish_defaults d WHERE d.user_id = ?`,
    ).bind(me),
    env.DB.prepare("SELECT settings FROM blog_settings WHERE user_id = ?").bind(me),
  ]);
  const row = ((saved?.results ?? []) as PublishDefaultsRow[])[0] ?? null;
  const blog = ((settings?.results ?? []) as { settings: string }[])[0];
  const contents = withDefaults(blog ? (JSON.parse(blog.settings) as SavedSettings) : null).contents;
  const data: PublishDefaults = toPublishDefaults(row, contents.defaultState);
  ok(res, data);
});

/**
 * 글 읽기 (8-1·8-4). Who sees it is canRead: public → anyone, neighbor·mutual → the author's neighbours (#245),
 * private → the author; everybody else gets 404 as if it did not exist. Someone else on a 보호 post (#254) gets its
 * title only (toProtectedPreview) until POST /:id/unlock. ?for=edit is the author's own post with its revision, to fill the editor (8-4 [수정하기]).
 */
postsRouter.get("/:id", async (req, res) => {
  const forEdit = req.query.for === "edit";
  if (req.query.for !== undefined && !forEdit) throw new ApiError(400, "VALIDATION_FAILED", "for는 edit만 보낼 수 있어요.");
  const me = forEdit ? requireUser(res) : optionalUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  const [post, tags, notices, sizes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${POST_COLUMNS}, ${neighborColumns("posts")} FROM posts WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL`,
    ).bind(me, me, id),
    env.DB.prepare("SELECT tag FROM post_tags WHERE post_id = ? ORDER BY rowid").bind(id),
    // 운영자가 지운 카테고리 안내: the author only, until [확인] (shared-categories.ts) or a new category.
    env.DB.prepare(
      "SELECT n.name, n.reason FROM post_category_notices n JOIN posts p ON p.id = n.post_id WHERE n.post_id = ? AND p.author_id = ? AND p.category_id IS NULL",
    ).bind(id, me),
    env.DB.prepare(PHOTO_SIZES_SQL).bind(id),
  ]);
  const row = (post?.results as (PostRow & { revision: number })[] | undefined)?.[0];
  if (row && !forEdit && !canRead(row, me, false) && row.is_protected === 1 && row.admin_locked === 0) {
    return ok(res, toProtectedPreview(row));
  }
  if (!row || !canRead(row, me, forEdit)) throw postNotFound();
  const data: Post = withPhotoSizes(toPost(row, ((tags?.results ?? []) as { tag: string }[]).map((t) => t.tag), forEdit), (sizes?.results ?? []) as PhotoSizeRow[]);
  const notice = notices?.results[0] as CategoryNotice | undefined;
  if (notice) data.categoryNotice = notice;
  ok(res, data, forEdit ? { revision: row.revision } : {});
});

/**
 * 보호 글 잠금 풀기 (#254, 8-1): the right password answers the whole post, a wrong one 403. Sign-in needed so each
 * user gets 10 tries a minute (UNLOCK_RATE_LIMITER in /wrangler.jsonc), counted before anything is read. Not a 보호
 * post (or admin-locked, deleted, missing) is 404. Nothing is remembered: opening the post again asks again.
 */
postsRouter.post("/:id/unlock", async (req, res) => {
  const me = requireUser(res);
  const id = parsePostId(String(req.params.id), postNotFound);
  const { password } = parseInput(UnlockBody, req.body);
  const { success } = await env.UNLOCK_RATE_LIMITER.limit({ key: `unlock:${me}` });
  if (!success) throw new ApiError(429, "TOO_MANY_REQUESTS", "비밀번호를 너무 많이 시도했어요. 1분 후 다시 시도해 주세요.");
  const [post, tags, sizes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${POST_COLUMNS}, password_hash FROM posts
        WHERE id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND visibility = 'private' AND password_hash IS NOT NULL AND admin_locked = 0`,
    ).bind(id),
    env.DB.prepare("SELECT tag FROM post_tags WHERE post_id = ? ORDER BY rowid").bind(id),
    env.DB.prepare(PHOTO_SIZES_SQL).bind(id),
  ]);
  const row = (post?.results as (PostRow & { password_hash: string })[] | undefined)?.[0];
  if (!row) throw postNotFound();
  // Over 72 bytes can never be a saved password, and bcrypt would compare only its first 72 bytes: wrong (#254).
  if (!fitsBcrypt(password) || !checkPassword(password, row.password_hash)) throw wrongPassword();
  const { password_hash: _hash, ...rest } = row;
  const data: Post = withPhotoSizes(toPost(rest, ((tags?.results ?? []) as { tag: string }[]).map((t) => t.tag)), (sizes?.results ?? []) as PhotoSizeRow[]);
  ok(res, data);
});

/**
 * 지우기 (8-4 [삭제하기], 8-13 글 관리): my published posts go to the trash (deleted_at) together.
 * If any id is not one of them (someone else's, missing, already deleted), nothing is deleted and the answer is 404:
 * the count check sits in the one UPDATE, so its 0 rows undo the batch.
 */
postsRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  const list = JSON.stringify(ids);
  const mine = `author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))`;
  const now = new Date().toISOString();
  const trash = env.DB.prepare(
    `UPDATE posts SET deleted_at = ?, updated_at = ?
      WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = ?`,
  ).bind(now, now, me, list, me, list, ids.length);
  if (!(await saveOnce(res, [trash], null))) throw postNotFound();
});

// ---- 블로그 글 목록·글 관리 목록 (#76) ----

/** excerpt is cut in SQL: substr counts characters (an emoji is not split in half) and the full body is not read. */
const LIST_COLUMNS = `p.id, p.title, substr(p.plain_text, 1, ${EXCERPT_LENGTH}) AS excerpt, p.category_id, p.cover_photo_id, p.is_notice,
  p.visibility, p.published_at, p.admin_locked, p.author_id, p.password_hash IS NOT NULL AS is_protected, p.slug`;
/** A chosen category: itself and, when it is a top-level one, its sub categories (the category window groups them so). */
const IN_CATEGORY = "p.category_id IN (SELECT id FROM categories WHERE user_id = ? AND (id = ? OR parent_id = ?))";

/** Mounted at /api/blogs/:userId/posts, so the router needs the parent's :userId. */
export const blogPostsRouter = Router({ mergeParams: true });

/**
 * 블로그 글 목록 (8-5): published, not deleted posts, newest (latest) or oldest publish first, POST_PAGE_SIZE per page.
 * The owner sees every post; others see the ones canRead allows (8-1, #245: public, and neighbour ones by the rule) and
 * the titles of 보호 posts (#254, not when filtering by tag: a tag can tell what is inside). No sign-in needed.
 */
blogPostsRouter.get("/", async (req, res) => {
  const userId = parseBlogUserId(String((req.params as { userId?: string }).userId));
  const viewer = optionalUser(res);
  const query = parseBlogPostsQuery(req.query);
  const where = [
    "p.author_id = ?", "p.status = 'PUBLISHED'", "p.deleted_at IS NULL", "p.kind = 'post'",
    query.tag === undefined ? listedSql("p") : readableSql("p"),
  ];
  const values: (string | number | null)[] = [userId, ...readableValues(viewer)];
  if (query.category !== undefined) {
    where.push(IN_CATEGORY);
    values.push(userId, query.category, query.category);
  }
  if (query.tag !== undefined) {
    where.push("EXISTS (SELECT 1 FROM post_tags t WHERE t.post_id = p.id AND t.tag = ?)");
    values.push(query.tag);
  }
  const [cmp, dir] = query.sort === "latest" ? ["<", "DESC"] : [">", "ASC"];
  if (query.cursor) {
    where.push(`(p.published_at, p.id) ${cmp} (?, ?)`);
    values.push(query.cursor.at, query.cursor.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT ${LIST_COLUMNS} FROM posts p WHERE ${where.join(" AND ")} ORDER BY p.published_at ${dir}, p.id ${dir} LIMIT ?`,
  )
    .bind(...values, POST_PAGE_SIZE + 1)
    .all<PostListRow>();
  const { items, nextCursor } = toBlogPostPage(results, viewer);
  ok(res, items, { nextCursor });
});

/** Mounted at /api/manage/posts. */
export const managePostsRouter = Router();

/**
 * 글 관리 목록 (8-13): my published, not deleted posts with the 보기·검색 filters, numbered pages of POST_PAGE_SIZE.
 * total is every match, so the screen can draw its page numbers.
 */
managePostsRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const query = parseManagePostsQuery(req.query);
  const scheduled = query.state === "scheduled";
  // state=scheduled (#318): my scheduled drafts instead of published posts, soonest first. Posts only (#317).
  const where = [
    "p.author_id = ?", scheduled ? "p.status = 'DRAFT' AND p.publish_at IS NOT NULL" : "p.status = 'PUBLISHED'", "p.deleted_at IS NULL", "p.kind = 'post'",
  ];
  const values: (string | number)[] = [me];
  // 보호 is a private row with a password (#254): state=protected and state=private split the private rows by it.
  if (scheduled) {
    // no visibility filter
  } else if (query.state === "protected") where.push("p.visibility = 'private' AND p.password_hash IS NOT NULL");
  else if (query.state === "private") where.push("p.visibility = 'private' AND p.password_hash IS NULL");
  else if (query.state !== "all") {
    where.push("p.visibility = ?");
    values.push(query.state);
  }
  if (query.category === "none") where.push("p.category_id IS NULL");
  else if (query.category !== undefined) {
    where.push(IN_CATEGORY);
    values.push(me, query.category, query.category);
  }
  if (query.q !== undefined) {
    if (query.field === "tag") where.push("EXISTS (SELECT 1 FROM post_tags t WHERE t.post_id = p.id AND t.tag = ?)");
    // instr, not LIKE: D1 refuses a LIKE pattern over 50 bytes (500), and q may be 100 characters (#272, 세웅님 #258).
    // % and _ are plain letters to instr; lower() on both sides ignores ASCII case as LIKE did.
    else where.push(`instr(lower(p.${query.field === "title" ? "title" : "plain_text"}), lower(?)) > 0`);
    values.push(query.q);
  }
  const dir = query.sort === "latest" ? "DESC" : "ASC";
  const filter = where.join(" AND ");
  const [count, page] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM posts p WHERE ${filter}`).bind(...values),
    env.DB.prepare(
      `SELECT ${LIST_COLUMNS}, p.publish_at FROM posts p WHERE ${filter}
        ORDER BY ${scheduled ? "p.publish_at ASC, p.id ASC" : `p.published_at ${dir}, p.id ${dir}`} LIMIT ? OFFSET ?`,
    ).bind(...values, POST_PAGE_SIZE, (query.page - 1) * POST_PAGE_SIZE),
  ]);
  const data: ManagePostPage = {
    items: ((page?.results ?? []) as PostListRow[]).map(toManageItem),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page: query.page,
    pageSize: POST_PAGE_SIZE,
  };
  ok(res, data);
});

// ---- 공지·페이지·서식 관리 (8-13, #317) ----

/** Published posts of mine matching `which` (no binds), title search, newest publish first: the 글 관리 page shape. */
async function managedPosts(me: string, which: string, query: { page: number; q: string | undefined }): Promise<ManagePostPage> {
  const where = ["p.author_id = ?", "p.status = 'PUBLISHED'", "p.deleted_at IS NULL", which];
  const values: (string | number)[] = [me];
  if (query.q !== undefined) {
    // instr, not LIKE: D1 refuses a LIKE pattern over 50 bytes (#272).
    where.push("instr(lower(p.title), lower(?)) > 0");
    values.push(query.q);
  }
  const filter = where.join(" AND ");
  const [count, page] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM posts p WHERE ${filter}`).bind(...values),
    env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM posts p WHERE ${filter} ORDER BY p.published_at DESC, p.id DESC LIMIT ? OFFSET ?`)
      .bind(...values, POST_PAGE_SIZE, (query.page - 1) * POST_PAGE_SIZE),
  ]);
  return {
    items: ((page?.results ?? []) as PostListRow[]).map(toManageItem),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page: query.page,
    pageSize: POST_PAGE_SIZE,
  };
}

/**
 * Moves my published posts matching `which` to the trash, all or none (404), like DELETE /api/posts: the count check is
 * in the one UPDATE, so its 0 rows undo the batch.
 */
async function trashManaged(res: Response, me: string, ids: string[], which: string): Promise<void> {
  const list = JSON.stringify(ids);
  const mine = `author_id = ? AND status = 'PUBLISHED' AND deleted_at IS NULL AND ${which} AND id IN (SELECT value FROM json_each(?))`;
  const now = new Date().toISOString();
  const trash = env.DB.prepare(
    `UPDATE posts SET deleted_at = ?, updated_at = ? WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = ?`,
  ).bind(now, now, me, list, me, list, ids.length);
  if (!(await saveOnce(res, [trash], null))) throw postNotFound();
}

const NOTICE = "p.kind = 'post' AND p.is_notice = 1";
const PAGE = "p.kind = 'page'";

/** Mounted at /api/manage/notices: 공지 관리. A notice is a post with isNotice, not a kind. */
export const manageNoticesRouter = Router();
manageNoticesRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  ok(res, await managedPosts(me, NOTICE, parseManageListQuery(req.query)));
});
manageNoticesRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  await trashManaged(res, me, ids, NOTICE.replaceAll("p.", ""));
});

/** Mounted at /api/manage/pages: 페이지 관리. */
export const managePagesRouter = Router();
managePagesRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  ok(res, await managedPosts(me, PAGE, parseManageListQuery(req.query)));
});
managePagesRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  await trashManaged(res, me, ids, PAGE.replaceAll("p.", ""));
});

/** Mounted at /api/manage/templates: 서식 관리. Templates are drafts that are never published; newest save first. */
export const manageTemplatesRouter = Router();
manageTemplatesRouter.get("/", async (req, res) => {
  const me = requireUser(res);
  const query = parseManageListQuery(req.query);
  const where = ["author_id = ?", "status = 'DRAFT'", "deleted_at IS NULL", "kind = 'template'"];
  const values: (string | number)[] = [me];
  if (query.q !== undefined) {
    where.push("instr(lower(title), lower(?)) > 0");
    values.push(query.q);
  }
  const filter = where.join(" AND ");
  const [count, page] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM posts WHERE ${filter}`).bind(...values),
    env.DB.prepare(`SELECT id, title, updated_at FROM posts WHERE ${filter} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...values, POST_PAGE_SIZE, (query.page - 1) * POST_PAGE_SIZE),
  ]);
  const data: ManageTemplatePage = {
    items: ((page?.results ?? []) as TemplateRow[]).map(toTemplateItem),
    total: ((count?.results ?? []) as { n: number }[])[0]?.n ?? 0,
    page: query.page,
    pageSize: POST_PAGE_SIZE,
  };
  ok(res, data);
});

/**
 * Templates are deleted for good, like a draft (DELETE /drafts/:id), with their post_media rows; all or none (404).
 * The count check is in the last DELETE, so its 0 rows undo the post_media deletes too.
 */
manageTemplatesRouter.delete("/", idempotent, async (req, res) => {
  const me = requireUser(res);
  const { ids } = parseInput(DeletePostsBody, req.body);
  const list = JSON.stringify(ids);
  const mine = "author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL AND kind = 'template' AND id IN (SELECT value FROM json_each(?))";
  const unbind = env.DB.prepare(`DELETE FROM post_media WHERE post_id IN (SELECT id FROM posts WHERE ${mine})`).bind(me, list);
  const remove = env.DB.prepare(`DELETE FROM posts WHERE ${mine} AND (SELECT count(*) FROM posts WHERE ${mine}) = ?`)
    .bind(me, list, me, list, ids.length);
  if (!(await saveOnce(res, [unbind, remove], null))) throw postNotFound();
});
