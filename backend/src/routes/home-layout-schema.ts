// 블로그 홈 배치·주제 목록 (api/home-layout.ts, #433·#434) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { BlogTopic, HomeLayout, HomeSectionKey, TopicGroup } from "@api/home-layout";
import { ApiError } from "../http/errors";

/** 정해 둔 것이 없을 때의 순서(지금 화면 그대로). */
export const HOME_SECTION_KEYS = ["hot", "popular", "neighbor", "focus"] as const satisfies readonly HomeSectionKey[];
/** 주제는 모두 합쳐 이만큼까지. */
export const TOPICS_MAX = 60;
/** posts.topic CHECK(posts-schema.ts TOPIC_MAX)와 같다. */
export const TOPIC_NAME_MAX = 30;

const topicName = (what: string) =>
  z
    .string({ message: `${what}을 글자로 보내 주세요.` })
    .transform((s) => s.trim())
    .pipe(z.string().min(1, `${what}을 적어 주세요.`).max(TOPIC_NAME_MAX, `${what}은 ${TOPIC_NAME_MAX}자까지 쓸 수 있어요.`));

/** PUT /api/admin/home-layout body. 주제가 지금 DB에 있는지(was), 지워지는 주제에 글이 있는지는 home-layout.ts가 본다. */
export const PutHomeLayoutBody = z.strictObject({
  sections: z
    .array(z.strictObject({ key: z.enum(HOME_SECTION_KEYS, { message: "영역(key)이 올바르지 않습니다." }), visible: z.boolean() }))
    .length(HOME_SECTION_KEYS.length, `영역 ${HOME_SECTION_KEYS.length}개를 모두 보내 주세요.`)
    .refine((s) => new Set(s.map((x) => x.key)).size === s.length, "같은 영역을 두 번 보낼 수 없어요.")
    .refine((s) => s.some((x) => x.visible), "한 영역은 보여야 해요."),
  topics: z
    .array(
      z.strictObject({
        name: topicName("주제 이름"),
        group: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], { message: "주제 묶음(group)은 1~4로 보내 주세요." }),
        hidden: z.boolean(),
        was: topicName("바꾸기 전 이름").nullable(),
      }),
    )
    .min(1, "주제는 하나 이상 있어야 해요.")
    .max(TOPICS_MAX, `주제는 ${TOPICS_MAX}개까지 둘 수 있어요.`)
    .refine((t) => new Set(t.map((x) => x.name)).size === t.length, "같은 이름의 주제가 둘 있어요.")
    .refine((t) => { const was = t.flatMap((x) => (x.was ? [x.was] : [])); return new Set(was).size === was.length; }, "한 주제를 두 번 바꿀 수 없어요."),
});
export type PutHomeLayoutInput = z.infer<typeof PutHomeLayoutBody>;

export const unknownTopic = (name: string) => new ApiError(400, "VALIDATION_FAILED", `없는 주제예요: ${name}`);
export const topicInUse = (names: string[]) =>
  new ApiError(400, "VALIDATION_FAILED", `글이 있는 주제는 지울 수 없어요: ${names.join(", ")}. 숨겨 주세요.`);

/** 저장할 주제 목록과 지금 이름들 → 바꿀 이름(from→to), 지울 이름. was가 지금 목록에 없으면 400. */
export function planTopics(topics: PutHomeLayoutInput["topics"], current: readonly string[]) {
  const now = new Set(current);
  for (const t of topics) if (t.was !== null && !now.has(t.was)) throw unknownTopic(t.was);
  const kept = new Set(topics.flatMap((t) => (t.was ? [t.was] : [])));
  return {
    renames: topics.filter((t) => t.was !== null && t.was !== t.name).map((t) => ({ from: t.was as string, to: t.name })),
    // 새 주제가 지우는 주제와 같은 이름이면 지우는 것이 아니다(그대로 남는다).
    removed: current.filter((n) => !kept.has(n) && !topics.some((t) => t.was === null && t.name === n)),
  };
}

export interface SectionRow {
  key: string;
  visible: number;
}
export interface TopicRow {
  name: string;
  grp: number;
  hidden: number;
}

/** Saved rows (by position) and topics → HomeLayout. Missing keys keep their default place after the saved ones. */
export function toHomeLayout(rows: SectionRow[], topics: TopicRow[]): HomeLayout {
  const known = rows.filter((r): r is SectionRow & { key: HomeSectionKey } => (HOME_SECTION_KEYS as readonly string[]).includes(r.key));
  const seen = new Set(known.map((r) => r.key));
  const sections = [
    ...known.map((r) => ({ key: r.key, visible: r.visible === 1 })),
    ...HOME_SECTION_KEYS.filter((k) => !seen.has(k)).map((key) => ({ key, visible: true })),
  ];
  return { sections, topics: topics.map((t): BlogTopic => ({ name: t.name, group: t.grp as TopicGroup, hidden: t.hidden === 1 })) };
}
