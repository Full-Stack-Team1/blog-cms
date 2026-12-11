// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/home-slots/[placementId]/edit/page.tsx (설명 주석 없음)
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@/screens/operator/shims/react-query";
import { useParams, useRouter } from "@/screens/operator/shims/next-navigation";
import { toast } from "sonner";
import { AdPlacementForm } from "@/screens/operator/console/web/components/op/ad-placement-form";
import { EmptyState } from "@/screens/operator/console/web/components/op/empty-state";
import { orpc } from "@/screens/operator/shims/orpc";

export default function EditAdPlacementPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { placementId } = useParams<{ placementId: string }>();
  const catalogQuery = useQuery(
    orpc.op.adProducts.listCatalogAdmin.queryOptions()
  );
  const placement = catalogQuery.data?.find((p) => p.id === placementId);

  const updatePlacement = useMutation(
    orpc.op.adProducts.updatePlacement.mutationOptions({
      onSuccess: async () => {
        toast.success("노출 위치를 수정했어요.");
        await queryClient.invalidateQueries({
          queryKey: orpc.op.adProducts.listCatalogAdmin.queryKey(),
        });
        router.push("/moderator/home-slots");
      },
      onError: (error) => toast.error(error.message),
    })
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-5 py-6 md:px-6">
      <h1 className="m-0 font-extrabold text-2xl">노출 위치 수정</h1>
      {catalogQuery.isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : null}
      {catalogQuery.isLoading || placement ? null : (
        <EmptyState
          description="이미 삭제되었거나 잘못된 주소일 수 있어요."
          title="노출 위치를 찾을 수 없어요"
        />
      )}
      {placement ? (
        <AdPlacementForm
          initialValue={{
            name: placement.name,
            description: placement.description ?? "",
            kind: placement.kind,
          }}
          onSubmit={(draft) =>
            updatePlacement.mutate({
              id: placementId,
              name: draft.name,
              description: draft.description.trim() || null,
              kind: draft.kind,
            })
          }
          pending={updatePlacement.isPending}
          submitLabel="수정 저장"
        />
      ) : null}
    </div>
  );
}
