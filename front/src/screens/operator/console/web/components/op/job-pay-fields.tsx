// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/job-pay-fields.tsx (설명 주석 없음)
import {
  JOB_PAY_AMOUNT_MAX,
  JOB_PAY_AMOUNT_MAX_MESSAGE,
} from "@/screens/operator/console/api/services/op-job-pay";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { FieldError, FieldLabel } from "@/screens/operator/console/web/components/op/form-message";
import { PayAmountHint } from "@/screens/operator/console/web/components/op/pay-amount-hint";
import type { JobFormErrors } from "@/screens/operator/console/web/lib/op-job-form";
import { NEGOTIABLE_PAY_UNIT, payUnitOptions } from "@/screens/operator/console/web/lib/op-options";

const selectTriggerClassName = "w-full text-sm data-[size=default]:h-9";

interface JobPayFieldsProps {
  errors?: Pick<JobFormErrors, "payAmount" | "payUnit">;
  // 등록·수정 폼의 updateFormValue를 그대로 받는다.
  onChange: (field: "payAmount" | "payUnit", value: string) => void;
  payAmount: string;
  payUnit: string;
}

// 급여 금액은 단위에 딸려 있다("협의"면 금액 자체가 없다). 등록·수정 폼이 같은
// 컴포넌트를 공유해 두 화면이 어긋나지 않게 한다.
export function JobPayFields({
  errors,
  onChange,
  payAmount,
  payUnit,
}: JobPayFieldsProps) {
  const isNegotiable = payUnit === NEGOTIABLE_PAY_UNIT;
  const numericPayAmount = Number(payAmount);
  const livePayAmountError =
    payAmount.trim() !== "" && numericPayAmount > JOB_PAY_AMOUNT_MAX
      ? JOB_PAY_AMOUNT_MAX_MESSAGE
      : errors?.payAmount;

  return (
    <>
      {isNegotiable ? null : (
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="payAmount">급여 금액</FieldLabel>
          <Input
            aria-describedby={
              livePayAmountError ? "payAmount-error" : undefined
            }
            aria-invalid={Boolean(livePayAmountError)}
            id="payAmount"
            inputMode="numeric"
            min="1"
            name="payAmount"
            onChange={(event) => onChange("payAmount", event.target.value)}
            placeholder="예: 12000…"
            required
            type="number"
            value={payAmount}
          />
          <PayAmountHint payAmount={payAmount} payUnit={payUnit} />
          <FieldError id="payAmount-error" message={livePayAmountError} />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="payUnit">급여 단위</FieldLabel>
        <Select
          name="payUnit"
          onValueChange={(value) => onChange("payUnit", value ?? "")}
          required
          value={payUnit}
        >
          <SelectTrigger
            aria-describedby={errors?.payUnit ? "payUnit-error" : undefined}
            aria-invalid={Boolean(errors?.payUnit)}
            className={selectTriggerClassName}
            id="payUnit"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {payUnitOptions.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id="payUnit-error" message={errors?.payUnit} />
        {isNegotiable ? (
          <p className="text-muted-foreground text-xs">
            금액 없이 "면접 후 급여 협의"로 게시됩니다.
          </p>
        ) : null}
      </div>
    </>
  );
}
