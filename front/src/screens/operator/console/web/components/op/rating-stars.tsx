// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/rating-stars.tsx (설명 주석 없음)
import { cn } from "@/ui/lib/cn";

// 표시 전용 별점(1~5). 채워진 별·빈 별을 ★ 텍스트로 그린다.
// 입력용 별점은 review-form.tsx의 버튼을 그대로 쓴다(이건 읽기 전용).
export function RatingStars({
  className,
  rating,
}: {
  className?: string;
  rating: number;
}) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));

  return (
    <span
      aria-label={`별점 ${filled}점`}
      className={cn(
        "inline-flex items-center gap-0.5 font-bold text-sm",
        className
      )}
      role="img"
    >
      <span className="text-amber-500">{"★".repeat(filled)}</span>
      <span className="text-muted-foreground">{"★".repeat(5 - filled)}</span>
    </span>
  );
}
