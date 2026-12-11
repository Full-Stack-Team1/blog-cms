// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/comments/page.tsx (설명 주석 없음)
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@/screens/operator/shims/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/screens/operator/console/web/components/op/empty-state";
import { PageControls } from "@/screens/operator/console/web/components/op/page-controls";
import { RatingStars } from "@/screens/operator/console/web/components/op/rating-stars";
import { REVIEW_STATUS_LABELS } from "@/screens/operator/console/web/lib/op/moderation-labels";
import { orpc } from "@/screens/operator/shims/orpc";

// 후기 검수 상태 필터. "all"은 서버에 status 미전달(전체 조회)로 매핑한다.
type ReviewFilter = "all" | "published" | "pending_review" | "hidden";
type ReviewStatus = "published" | "pending_review" | "hidden";
const PAGE_SIZE = 10;

const REVIEW_FILTERS: { value: ReviewFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "published", label: "게시됨" },
  { value: "pending_review", label: "검수 대기" },
  { value: "hidden", label: "숨김" },
];

// 라벨은 lib/op/moderation-labels의 REVIEW_STATUS_LABELS 공용 맵을 쓰고,
// 배지 톤(variant)만 화면 로컬로 유지한다.
const REVIEW_STATUS_BADGE_VARIANT: Record<
  ReviewStatus,
  "success" | "warning" | "secondary"
> = {
  published: "success",
  pending_review: "warning",
  hidden: "secondary",
};

const formatDate = (value: Date | string) =>
  new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));

// 인라인 조치 확인 대상(어떤 후기를 어떤 상태로 바꾸는지).
interface PendingAction {
  label: string;
  reviewId: string;
  status: ReviewStatus;
}

export default function ModeratorReviewsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");

  const reviewsQuery = useQuery(
    orpc.op.moderation.listReviews.queryOptions({
      input: {
        page,
        pageSize: PAGE_SIZE,
        status: filter === "all" ? undefined : filter,
      },
    })
  );
  const setStatus = useMutation(
    orpc.op.moderation.setReviewStatus.mutationOptions({
      onSuccess: async () => {
        toast.success("후기 상태를 변경했어요.");
        setPending(null);
        setReason("");
        // 부분 키(status 생략)로 모든 상태 필터 캐시를 함께 무효화한다.
        await queryClient.invalidateQueries({
          queryKey: orpc.op.moderation.listReviews.key(),
        });
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const reviews = reviewsQuery.data?.items ?? [];
  const totalCount = reviewsQuery.data?.totalCount ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const canConfirm = reason.trim().length >= 2 && !setStatus.isPending;

  const openAction = (action: PendingAction) => {
    setPending(action);
    setReason("");
  };

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-5 py-6 md:px-6">
      <h1 className="m-0 font-extrabold text-2xl">후기 관리</h1>
      <Tabs
        onValueChange={(value) => {
          setFilter(value as ReviewFilter);
          setPage(1);
        }}
        value={filter}
      >
        <TabsList className="max-w-full flex-wrap">
          {REVIEW_FILTERS.map((option) => (
            <TabsTrigger key={option.value} value={option.value}>
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {reviews.length === 0 ? (
        <EmptyState
          description="선택한 상태에 해당하는 후기가 없어요."
          title="표시할 후기가 없어요"
        />
      ) : null}
      {reviews.map((item) => {
        const isPendingRow = pending?.reviewId === item.id;
        return (
          <Card key={item.id}>
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <RatingStars rating={item.rating} />
                <Badge variant={REVIEW_STATUS_BADGE_VARIANT[item.status]}>
                  {REVIEW_STATUS_LABELS[item.status]}
                </Badge>
                <span className="ml-auto text-muted-foreground text-xs">
                  {formatDate(item.createdAt)}
                </span>
              </div>
              <CardTitle className="text-base">{item.jobPostTitle}</CardTitle>
              <p className="m-0 text-muted-foreground text-sm">
                {item.organizationDisplayName} · 작성자{" "}
                {item.reviewerDisplayName ?? "익명"}
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="m-0 whitespace-pre-wrap text-foreground text-sm leading-relaxed">
                {item.body}
              </p>
              {isPendingRow ? (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
                  <label
                    className="font-bold text-foreground text-sm"
                    htmlFor={`reason-${item.id}`}
                  >
                    {pending.label} 사유 (2자 이상)
                  </label>
                  <Textarea
                    id={`reason-${item.id}`}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="조치 사유를 입력하면 감사 로그에 남아요."
                    value={reason}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      disabled={setStatus.isPending}
                      onClick={() => {
                        setPending(null);
                        setReason("");
                      }}
                      size="sm"
                      variant="ghost"
                    >
                      취소
                    </Button>
                    <Button
                      disabled={!canConfirm}
                      onClick={() =>
                        setStatus.mutate({
                          reason: reason.trim(),
                          reviewId: pending.reviewId,
                          status: pending.status,
                        })
                      }
                      size="sm"
                      variant={
                        pending.status === "hidden" ? "destructive" : "outline"
                      }
                    >
                      {pending.label} 확정
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-end gap-2">
                  {item.status === "published" ? null : (
                    <Button
                      onClick={() =>
                        openAction({
                          label:
                            item.status === "hidden" ? "게시 복원" : "게시",
                          reviewId: item.id,
                          status: "published",
                        })
                      }
                      size="sm"
                      variant="outline"
                    >
                      {item.status === "hidden" ? "게시 복원" : "게시"}
                    </Button>
                  )}
                  {item.status === "hidden" ? null : (
                    <Button
                      onClick={() =>
                        openAction({
                          label: "숨김",
                          reviewId: item.id,
                          status: "hidden",
                        })
                      }
                      size="sm"
                      variant="destructive"
                    >
                      숨김
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      {reviews.length > 0 ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <span className="text-muted-foreground text-sm">
            전체 {totalCount}건 · {page} / {pageCount} 페이지
          </span>
          <PageControls
            disabled={reviewsQuery.isFetching}
            onPageChange={setPage}
            page={page}
            pageCount={pageCount}
          />
        </div>
      ) : null}
    </div>
  );
}
