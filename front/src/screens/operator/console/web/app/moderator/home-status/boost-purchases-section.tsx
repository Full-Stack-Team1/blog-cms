// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 운영자 결제 관리: 끌어올리기 옵션 구매 입금 확인 섹션.
// 공고 유료 노출과 별개로, 구인자가 산 끌어올리기 옵션(무통장 등)의 입금을 여기서 확인한다.
// unpaid → 입금 확인(paid 전환)·취소, paid → 미결제로(사용 흔적 있으면 서버가 거부, 메시지 toast).

import type { AppRouterClient } from "@/screens/operator/shims/api-router";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMutation, useQuery, useQueryClient } from "@/screens/operator/shims/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/screens/operator/console/web/components/op/empty-state";
import { StatusBadge } from "@/screens/operator/console/web/components/op/status-badge";
import { formatAdPrice } from "@/screens/operator/console/web/lib/op/ad-catalog";
import {
  formatBoostOptionSpec,
  JOB_BOOST_OPTION_TYPE_LABELS,
} from "@/screens/operator/console/web/lib/op/boost-options";
import { PAYMENT_STATUS_LABELS } from "@/screens/operator/console/web/lib/op/exposure";
import { formatDateTime } from "@/screens/operator/console/web/lib/op-format";
import { orpc } from "@/screens/operator/shims/orpc";

type BoostPurchase = Awaited<
  ReturnType<
    AppRouterClient["op"]["boostOptions"]["listPurchasesForPayment"]
  >
>[number];

// DB enum(job_boost_purchase.payment_method) 원값 노출 금지 → 라벨 경유.
const PAYMENT_METHOD_LABELS = {
  bank_transfer: "무통장입금",
  card: "카드",
} as const;

export function BoostPurchasesSection() {
  const queryClient = useQueryClient();
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);

  const queryInput = { onlyUnpaid } as const;
  const purchasesQuery = useQuery(
    orpc.op.boostOptions.listPurchasesForPayment.queryOptions({
      input: queryInput,
    })
  );

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: orpc.op.boostOptions.listPurchasesForPayment.queryKey({
        input: queryInput,
      }),
    });

  const confirmMutation = useMutation(
    orpc.op.boostOptions.confirmPurchasePayment.mutationOptions({
      onError: (error) =>
        toast(error.message || "입금 상태를 바꾸지 못했어요."),
      onSuccess: async (_data, variables) => {
        await invalidate();
        toast(
          variables.paymentStatus === "paid"
            ? "입금을 확인했어요."
            : "미결제로 되돌렸어요."
        );
      },
    })
  );

  const cancelMutation = useMutation(
    orpc.op.boostOptions.cancelPurchase.mutationOptions({
      onError: (error) => toast(error.message || "구매를 취소하지 못했어요."),
      onSuccess: async () => {
        await invalidate();
        toast("구매를 취소했어요.");
      },
    })
  );

  const purchases = purchasesQuery.data ?? [];

  const isRowPending = (id: string) =>
    (confirmMutation.isPending &&
      confirmMutation.variables?.purchaseId === id) ||
    (cancelMutation.isPending && cancelMutation.variables?.purchaseId === id);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-bold text-xl">끌어올리기 옵션 결제</h2>
          <p className="m-0 text-muted-foreground text-sm">
            공고에 구매한 끌어올리기 옵션의 입금을 확인합니다. 입금 확인 시
            옵션이 바로 활성화됩니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={onlyUnpaid}
            id="boost-only-unpaid"
            onCheckedChange={setOnlyUnpaid}
          />
          <Label htmlFor="boost-only-unpaid">미결제만 보기</Label>
        </div>
      </div>

      {purchasesQuery.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : null}

      {purchasesQuery.isError ? (
        <EmptyState
          description="목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."
          title="불러오기 실패"
        />
      ) : null}

      {purchasesQuery.isSuccess && purchases.length === 0 ? (
        <EmptyState
          description={
            onlyUnpaid
              ? "입금 확인 대기 중인 옵션 구매가 없어요."
              : "표시할 옵션 구매가 없어요."
          }
          title="옵션 구매가 없어요"
        />
      ) : null}

      {purchasesQuery.isSuccess && purchases.length > 0 ? (
        <>
          <div className="hidden rounded-xl border border-border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>공고 제목</TableHead>
                  <TableHead>업소</TableHead>
                  <TableHead>옵션</TableHead>
                  <TableHead>스펙</TableHead>
                  <TableHead>금액</TableHead>
                  <TableHead>결제수단</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead>구매일</TableHead>
                  <TableHead className="text-right">관리</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchases.map((purchase) => (
                  <PurchaseRow
                    isPending={isRowPending(purchase.id)}
                    key={purchase.id}
                    onCancel={() =>
                      cancelMutation.mutate({ purchaseId: purchase.id })
                    }
                    onSetPaid={() =>
                      confirmMutation.mutate({
                        paymentStatus: "paid",
                        purchaseId: purchase.id,
                      })
                    }
                    onSetUnpaid={() =>
                      confirmMutation.mutate({
                        paymentStatus: "unpaid",
                        purchaseId: purchase.id,
                      })
                    }
                    purchase={purchase}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col gap-3 md:hidden">
            {purchases.map((purchase) => (
              <PurchaseCard
                isPending={isRowPending(purchase.id)}
                key={purchase.id}
                onCancel={() =>
                  cancelMutation.mutate({ purchaseId: purchase.id })
                }
                onSetPaid={() =>
                  confirmMutation.mutate({
                    paymentStatus: "paid",
                    purchaseId: purchase.id,
                  })
                }
                onSetUnpaid={() =>
                  confirmMutation.mutate({
                    paymentStatus: "unpaid",
                    purchaseId: purchase.id,
                  })
                }
                purchase={purchase}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

interface PurchaseRowProps {
  isPending: boolean;
  onCancel: () => void;
  onSetPaid: () => void;
  onSetUnpaid: () => void;
  purchase: BoostPurchase;
}

function PurchaseActions({
  isPending,
  isUnpaid,
  onCancel,
  onSetPaid,
  onSetUnpaid,
}: Omit<PurchaseRowProps, "purchase"> & { isUnpaid: boolean }) {
  return isUnpaid ? (
    <>
      <Button disabled={isPending} onClick={onSetPaid} size="sm" type="button">
        입금 확인
      </Button>
      <Button
        disabled={isPending}
        onClick={onCancel}
        size="sm"
        type="button"
        variant="outline"
      >
        취소
      </Button>
    </>
  ) : (
    <Button
      disabled={isPending}
      onClick={onSetUnpaid}
      size="sm"
      type="button"
      variant="outline"
    >
      미결제로
    </Button>
  );
}

function PurchaseCard(props: PurchaseRowProps) {
  const { purchase } = props;
  const isUnpaid = purchase.paymentStatus === "unpaid";
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 break-words font-semibold text-base">
            {purchase.jobPostTitle}
          </h3>
          <p className="m-0 text-muted-foreground text-sm">
            {purchase.organizationDisplayName}
          </p>
        </div>
        <StatusBadge tone={isUnpaid ? "warning" : "good"}>
          {PAYMENT_STATUS_LABELS[purchase.paymentStatus]}
        </StatusBadge>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <p className="m-0 text-muted-foreground">옵션</p>
          <p className="m-0">
            {JOB_BOOST_OPTION_TYPE_LABELS[purchase.optionType]}
          </p>
        </div>
        <div>
          <p className="m-0 text-muted-foreground">스펙</p>
          <p className="m-0">{formatBoostOptionSpec(purchase) || "-"}</p>
        </div>
        <div>
          <p className="m-0 text-muted-foreground">금액</p>
          <p className="m-0 font-medium">{formatAdPrice(purchase.amount)}</p>
        </div>
        <div>
          <p className="m-0 text-muted-foreground">결제수단</p>
          <p className="m-0">
            {purchase.paymentMethod
              ? PAYMENT_METHOD_LABELS[purchase.paymentMethod]
              : "-"}
          </p>
        </div>
        <div className="col-span-2">
          <p className="m-0 text-muted-foreground">구매일</p>
          <p className="m-0">{formatDateTime(purchase.createdAt)}</p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <PurchaseActions {...props} isUnpaid={isUnpaid} />
      </div>
    </article>
  );
}

function PurchaseRow({
  isPending,
  onCancel,
  onSetPaid,
  onSetUnpaid,
  purchase,
}: PurchaseRowProps) {
  const spec = formatBoostOptionSpec(purchase);
  const isUnpaid = purchase.paymentStatus === "unpaid";

  return (
    <TableRow>
      <TableCell className="whitespace-normal break-keep font-medium text-foreground">
        {purchase.jobPostTitle}
      </TableCell>
      <TableCell className="whitespace-normal break-keep text-muted-foreground">
        {purchase.organizationDisplayName}
      </TableCell>
      <TableCell>{JOB_BOOST_OPTION_TYPE_LABELS[purchase.optionType]}</TableCell>
      <TableCell className="text-muted-foreground">{spec || "-"}</TableCell>
      <TableCell className="font-medium text-foreground">
        {formatAdPrice(purchase.amount)}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {purchase.paymentMethod
          ? PAYMENT_METHOD_LABELS[purchase.paymentMethod]
          : "-"}
      </TableCell>
      <TableCell>
        <StatusBadge tone={isUnpaid ? "warning" : "good"}>
          {PAYMENT_STATUS_LABELS[purchase.paymentStatus]}
        </StatusBadge>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {formatDateTime(purchase.createdAt)}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-2">
          <PurchaseActions
            isPending={isPending}
            isUnpaid={isUnpaid}
            onCancel={onCancel}
            onSetPaid={onSetPaid}
            onSetUnpaid={onSetUnpaid}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
