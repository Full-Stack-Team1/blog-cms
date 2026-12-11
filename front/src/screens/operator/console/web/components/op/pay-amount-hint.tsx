// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/pay-amount-hint.tsx (설명 주석 없음)
import { cn } from "@/ui/lib/cn";

import {
  formatPayAmount,
  HOURLY_PAY_UNIT,
  isBelowMinimumHourlyWage,
  MINIMUM_HOURLY_WAGE,
  MINIMUM_HOURLY_WAGE_YEAR,
} from "@/screens/operator/console/web/lib/op-job-copy";

interface PayAmountHintProps {
  payAmount: string;
  payUnit: string;
}

export function PayAmountHint({ payAmount, payUnit }: PayAmountHintProps) {
  const formattedPay = formatPayAmount(payAmount);
  const isHourly = payUnit === HOURLY_PAY_UNIT;
  const belowMinimum = isBelowMinimumHourlyWage(payAmount, payUnit);
  const minimumWageText = `${MINIMUM_HOURLY_WAGE_YEAR}년 최저시급 ${MINIMUM_HOURLY_WAGE.toLocaleString(
    "ko-KR"
  )}원`;

  if (!(formattedPay || isHourly)) {
    return null;
  }

  return (
    <div className="flex flex-col gap-0.5">
      {formattedPay ? (
        <p className="text-muted-foreground text-xs">{`${payUnit} ${formattedPay}원`}</p>
      ) : null}
      {isHourly ? (
        <p
          className={cn(
            "text-xs",
            belowMinimum ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {belowMinimum ? `${minimumWageText}보다 낮아요.` : minimumWageText}
        </p>
      ) : null}
    </div>
  );
}
