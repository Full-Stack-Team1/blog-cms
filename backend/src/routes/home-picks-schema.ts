// 블로그 홈에 운영자가 고른 글 (api/home-picks.ts, #434) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { HotTopicPost } from "@api/home";
import type { AdminHomePicks, CollectionKind, HomeCollection, HomePicks, PickedPost } from "@api/home-picks";
import { ApiError } from "../http/errors";

export const FEATURED_MAX = 5;
export const COLLECTIONS_MAX = 5;
export const COLLECTION_POSTS_MAX: Record<CollectionKind, number> = { hot: 4, focus: 5 };
export const COLLECTION_TITLE_MAX = 40;
export const COLLECTION_LEAD_MAX = 100;
const KIND_NAME: Record<CollectionKind, string> = { hot: "핫토픽", focus: "FOCUS" };

export const notOpenPost = () => new ApiError(400, "VALIDATION_FAILED", "공개 글만 고를 수 있어요.");

const PostId = z.string({ message: "글 id를 글자로 보내 주세요." }).regex(/^[A-Za-z0-9_-]{1,64}$/, "글 id가 올바르지 않습니다.");
const unique = (ids: string[]) => new Set(ids).size === ids.length;

/** PUT /api/admin/home-picks body. */
export const PutHomePicksBody = z.strictObject({
  featured: z.array(PostId).max(FEATURED_MAX, `오늘의 블로그는 ${FEATURED_MAX}개까지 고를 수 있어요.`).refine(unique, "같은 글을 두 번 고를 수 없어요."),
  collections: z
    .array(
      z
        .strictObject({
          kind: z.enum(["hot", "focus"], { message: "묶음 종류(kind)는 hot이나 focus로 보내 주세요." }),
          title: z
            .string({ message: "묶음 제목을 적어 주세요." })
            .transform((s) => s.trim())
            .pipe(z.string().min(1, "묶음 제목을 적어 주세요.").max(COLLECTION_TITLE_MAX, `묶음 제목은 ${COLLECTION_TITLE_MAX}자까지 쓸 수 있어요.`)),
          lead: z
            .string({ message: "한 줄 설명을 글자로 보내 주세요." })
            .transform((s) => s.trim())
            .pipe(z.string().max(COLLECTION_LEAD_MAX, `한 줄 설명은 ${COLLECTION_LEAD_MAX}자까지 쓸 수 있어요.`)),
          postIds: z.array(PostId).min(1, "묶음마다 글을 하나 이상 넣어 주세요.").refine(unique, "같은 글을 두 번 고를 수 없어요."),
        })
        .superRefine((c, ctx) => {
          const max = COLLECTION_POSTS_MAX[c.kind];
          if (c.postIds.length > max) ctx.addIssue({ code: "custom", path: ["postIds"], message: `${KIND_NAME[c.kind]} 묶음에는 글을 ${max}개까지 넣을 수 있어요.` });
        }),
    )
    .superRefine((cs, ctx) => {
      for (const kind of ["hot", "focus"] as const)
        if (cs.filter((c) => c.kind === kind).length > COLLECTIONS_MAX)
          ctx.addIssue({ code: "custom", message: `${KIND_NAME[kind]} 묶음은 ${COLLECTIONS_MAX}개까지 만들 수 있어요.` });
    }),
});
export type PutHomePicksInput = z.infer<typeof PutHomePicksBody>;

/** Every post id the body names. */
export const pickedPostIds = (b: PutHomePicksInput) => [...new Set([...b.featured, ...b.collections.flatMap((c) => c.postIds)])];

export interface PickRow {
  /** "featured" or a collection id */
  slot: string;
  kind: CollectionKind | null;
  title: string | null;
  lead: string | null;
  id: string;
  post_title: string | null;
  excerpt: string | null;
  cover: string | null;
  author_id: string | null;
  nickname: string | null;
  login_id: string | null;
  published_at: string | null;
  /** 1 when the post is still public */
  open: number;
}

const toCard = (r: PickRow): HotTopicPost => ({
  id: r.id,
  title: r.post_title ?? "",
  excerpt: r.excerpt ?? "",
  photo: r.cover ? `/api/media/${r.cover}` : null,
  author: { id: r.author_id ?? "", nickname: r.nickname, loginId: r.login_id },
  publishedAt: r.published_at ?? "",
});
const toPicked = (r: PickRow): PickedPost => ({ id: r.id, title: r.post_title ?? "(지워진 글)", authorName: r.nickname ?? r.login_id, open: r.open === 1 });

/** Rows in slot order (featured first, then collections by position) then post order → groups. */
function group(rows: PickRow[]) {
  const featured = rows.filter((r) => r.slot === "featured");
  const collections: { kind: CollectionKind; title: string; lead: string; rows: PickRow[] }[] = [];
  for (const r of rows) {
    if (r.slot === "featured") continue;
    const last = collections.at(-1) as ((typeof collections)[number] & { slot?: string }) | undefined;
    if (last && last.slot === r.slot) last.rows.push(r);
    else collections.push(Object.assign({ kind: r.kind as CollectionKind, title: r.title ?? "", lead: r.lead ?? "", rows: [r] }, { slot: r.slot }));
  }
  return { featured, collections };
}

/** What the blog home shows: only public posts; a collection left with none goes. */
export function toHomePicks(rows: PickRow[]): HomePicks {
  const { featured, collections } = group(rows);
  const open = (c: (typeof collections)[number]): HomeCollection => ({ title: c.title, lead: c.lead, posts: c.rows.filter((r) => r.open === 1).map(toCard) });
  const shown = collections.map((c) => ({ kind: c.kind, c: open(c) })).filter((x) => x.c.posts.length > 0);
  return {
    featured: featured.filter((r) => r.open === 1).map(toCard),
    hot: shown.filter((x) => x.kind === "hot").map((x) => x.c),
    focus: shown.filter((x) => x.kind === "focus").map((x) => x.c),
  };
}

/** What the operator screen shows: every picked post, open or not. */
export function toAdminHomePicks(rows: PickRow[]): AdminHomePicks {
  const { featured, collections } = group(rows);
  return {
    featured: featured.map(toPicked),
    collections: collections.map((c) => ({ kind: c.kind, title: c.title, lead: c.lead, posts: c.rows.map(toPicked) })),
  };
}
