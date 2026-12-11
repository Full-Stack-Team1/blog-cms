// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/job-description-content.tsx (설명 주석 없음)
import {
  type JobDescriptionBlock,
  resolveJobDescriptionContent,
} from "@/screens/operator/console/api/services/op-job-description-blocks";

const BULLET_ITEM_SEPARATOR = /\n+/;

function DescriptionBlock({ block }: { block: JobDescriptionBlock }) {
  if (block.type === "heading") {
    return <h3 className="m-0 font-extrabold text-lg">{block.text}</h3>;
  }

  if (block.type === "bullet_list") {
    const itemOccurrences = new Map<string, number>();
    const items = block.text
      .split(BULLET_ITEM_SEPARATOR)
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map((text) => {
        const occurrence = (itemOccurrences.get(text) ?? 0) + 1;
        itemOccurrences.set(text, occurrence);
        return { key: `${block.id}-${text}-${occurrence}`, text };
      });

    return (
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-base leading-relaxed">
        {items.map((item) => (
          <li key={item.key}>{item.text}</li>
        ))}
      </ul>
    );
  }

  if (block.type === "callout") {
    return (
      <p className="m-0 whitespace-pre-line border border-brand-200 bg-brand-50 p-3 text-base text-brand-800 leading-relaxed">
        {block.text}
      </p>
    );
  }

  return (
    <p className="m-0 whitespace-pre-line text-base text-foreground leading-relaxed">
      {block.text}
    </p>
  );
}

export function JobDescriptionContent({
  description,
  descriptionBlocks,
}: {
  description: string;
  descriptionBlocks: JobDescriptionBlock[];
}) {
  const content = resolveJobDescriptionContent({
    description,
    descriptionBlocks,
  });

  return (
    <div className="flex flex-col gap-4">
      {content.showDescription ? (
        <p className="m-0 whitespace-pre-line text-base text-foreground leading-relaxed">
          {content.description}
        </p>
      ) : null}
      {content.blocks.map((block) => (
        <DescriptionBlock block={block} key={block.id} />
      ))}
    </div>
  );
}
