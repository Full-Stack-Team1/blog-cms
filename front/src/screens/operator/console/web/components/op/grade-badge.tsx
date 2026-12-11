// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/grade-badge.tsx (설명 주석 없음)
import { Badge } from "@/components/ui/badge";
import { cn } from "@/ui/lib/cn";
import Image from "@/screens/operator/shims/next-image";

interface Props {
  grade: { name: string; color: string | null; iconUrl?: string | null } | null;
}

export function GradeIcon({
  className,
  iconUrl,
  name,
}: {
  className?: string;
  iconUrl?: string | null;
  name: string;
}) {
  return iconUrl ? (
    <Image
      alt={`${name} 등급 아이콘`}
      className={cn("size-6 shrink-0 object-contain", className)}
      height={24}
      src={iconUrl}
      unoptimized
      width={24}
    />
  ) : null;
}

// 작성자명·회원 옆 등급 뱃지. 등급 없음(게스트·미산정)이면 렌더하지 않는다.
// v1은 shadcn secondary 톤으로 통일한다(인라인 style·raw hex 금지 규칙 준수).
// color 컬럼은 보존하되 색 구동 스타일은 frontend-design 후속에서 토큰으로 매핑한다.
export function GradeBadge({ grade }: Props) {
  if (!grade) {
    return null;
  }
  return (
    <Badge className="h-auto min-h-5 gap-1 text-sm" variant="secondary">
      <GradeIcon iconUrl={grade.iconUrl} name={grade.name} />
      {grade.name}
    </Badge>
  );
}
