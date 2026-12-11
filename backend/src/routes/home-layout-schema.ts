// 블로그 홈 배치·주제 숨기기 (api/home-layout.ts, #433) 입력 검사와 응답 모양. No Workers imports, so it is unit-tested.
import { z } from "zod";
import type { HomeLayout, HomeSectionKey } from "@api/home-layout";

/** 정해 둔 것이 없을 때의 순서(지금 화면 그대로). */
export const HOME_SECTION_KEYS = ["hot", "popular", "neighbor", "focus"] as const satisfies readonly HomeSectionKey[];

/** 글쓰기 발행 창의 주제(front/src/utils/post-editor-config.ts TOPICS와 같은 목록). 숨길 수 있는 것은 이 안에서만. */
export const BLOG_TOPICS: readonly string[] = [
  "문학·책", "영화", "미술·디자인", "공연·전시", "음악", "드라마", "스타·연예인", "만화·애니", "방송",
  "일상·생각", "육아·결혼", "반려동물", "좋은글·이미지", "패션·미용", "인테리어·DIY", "요리·레시피", "상품리뷰", "원예·재배",
  "게임", "스포츠", "사진", "자동차", "취미", "국내여행", "세계여행", "맛집",
  "IT·컴퓨터", "사회·정치", "건강·의학", "비즈니스·경제", "어학·외국어", "교육·학문",
];

/** PUT /api/admin/home-layout body. */
export const PutHomeLayoutBody = z.strictObject({
  sections: z
    .array(z.strictObject({ key: z.enum(HOME_SECTION_KEYS, { message: "영역(key)이 올바르지 않습니다." }), visible: z.boolean() }))
    .length(HOME_SECTION_KEYS.length, `영역 ${HOME_SECTION_KEYS.length}개를 모두 보내 주세요.`)
    .refine((s) => new Set(s.map((x) => x.key)).size === s.length, "같은 영역을 두 번 보낼 수 없어요.")
    .refine((s) => s.some((x) => x.visible), "한 영역은 보여야 해요."),
  hiddenTopics: z
    .array(z.string().refine((t) => BLOG_TOPICS.includes(t), "없는 주제예요."))
    .max(BLOG_TOPICS.length)
    .refine((t) => new Set(t).size === t.length, "같은 주제를 두 번 보낼 수 없어요."),
});

export interface SectionRow {
  key: string;
  visible: number;
}

/** Saved rows (by position) and hidden topics → HomeLayout. Missing keys keep their default place after the saved ones. */
export function toHomeLayout(rows: SectionRow[], hidden: string[]): HomeLayout {
  const known = rows.filter((r): r is SectionRow & { key: HomeSectionKey } => (HOME_SECTION_KEYS as readonly string[]).includes(r.key));
  const seen = new Set(known.map((r) => r.key));
  const sections = [
    ...known.map((r) => ({ key: r.key, visible: r.visible === 1 })),
    ...HOME_SECTION_KEYS.filter((k) => !seen.has(k)).map((key) => ({ key, visible: true })),
  ];
  return { sections, hiddenTopics: BLOG_TOPICS.filter((t) => hidden.includes(t)) };
}
