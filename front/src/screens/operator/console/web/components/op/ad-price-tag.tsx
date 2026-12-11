// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/ad-price-tag.tsx (설명 주석 없음)
import { cn } from "@/ui/lib/cn";
import { formatAdPrice, resolveAdPrice } from "@/screens/operator/console/web/lib/op/ad-catalog";

// 최종가 + 취소선 원가 + 차분한 "N% 할인" 텍스트. 할인이 없으면 원가만 평범하게 노출한다.
// priceClassName은 소비처가 강조 색·크기를 지정한다(코럴·프라이머리 등).
export function AdPriceTag({
  amount,
  className,
  discountPercent,
  priceClassName,
}: {
  amount: number;
  className?: string;
  discountPercent: number;
  priceClassName?: string;
}) {
  const price = resolveAdPrice(amount, discountPercent);

  if (!price.hasDiscount) {
    return <span className={cn(priceClassName)}>{formatAdPrice(amount)}</span>;
  }

  return (
    <span
      className={cn(
        "inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5",
        className
      )}
    >
      <span className={cn(priceClassName)}>
        {formatAdPrice(price.discountedAmount)}
      </span>
      <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
        <span className="text-muted-foreground text-xs line-through">
          {formatAdPrice(price.amount)}
        </span>
        <span className="font-medium text-brand-600 text-xs">
          {price.discountPercent}% 할인
        </span>
      </span>
    </span>
  );
}
