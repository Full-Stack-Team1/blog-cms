// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/home-slots/[placementId]/[productId]/edit/page.tsx (설명 주석 없음)
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@/screens/operator/shims/react-query";
import { useParams, useRouter } from "@/screens/operator/shims/next-navigation";
import { toast } from "sonner";
import { AdProductForm } from "@/screens/operator/console/web/components/op/ad-product-form";
import { EmptyState } from "@/screens/operator/console/web/components/op/empty-state";
import { orpc } from "@/screens/operator/shims/orpc";

export default function EditAdProductPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { placementId, productId } = useParams<{
    placementId: string;
    productId: string;
  }>();
  const catalogQuery = useQuery(
    orpc.op.adProducts.listCatalogAdmin.queryOptions()
  );
  const placement = catalogQuery.data?.find((p) => p.id === placementId);
  const product = placement?.products.find((item) => item.id === productId);
  // 급구 섹션이 숨김이면 노출 영역 선택지에서 "급구 채용 리스팅"을 뺀다(이미 급구로 저장된
  // 상품은 폼에서 값 유실 방지를 위해 그대로 유지).
  const exposureQuery = useQuery(
    orpc.op.siteSettings.getExposureSectionConfig.queryOptions()
  );

  const updateProduct = useMutation(
    orpc.op.adProducts.updateProduct.mutationOptions({
      onSuccess: async () => {
        toast.success("광고 상품을 수정했어요.");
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
      <h1 className="m-0 font-extrabold text-2xl">광고 상품 수정</h1>
      {catalogQuery.isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : null}
      {catalogQuery.isLoading || product ? null : (
        <EmptyState
          description="이미 삭제되었거나 잘못된 주소일 수 있어요."
          title="광고 상품을 찾을 수 없어요"
        />
      )}
      {product ? (
        <AdProductForm
          initialValue={{
            name: product.name,
            tagline: product.tagline ?? "",
            benefits: product.benefits,
            detailDesignPrice: product.detailDesignPrice ?? null,
            discountCampaigns: product.discountCampaigns.map((campaign) => ({
              discountPercent: campaign.discountPercent,
              endsAt: campaign.endsAt ? new Date(campaign.endsAt) : null,
              priceOptionDays: campaign.priceOptionDays,
              startsAt: new Date(campaign.startsAt),
              status: campaign.status,
            })),
            priceOptions: product.priceOptions,
            previewImageUrl: product.previewImageUrl ?? null,
            previewTemplate: product.previewTemplate,
            manualBoostsPerDay: product.manualBoostsPerDay ?? 0,
            autoBoostsPerDay: product.autoBoostsPerDay ?? 0,
            manualBoostCooldownMinutes:
              product.manualBoostCooldownMinutes ?? 10,
          }}
          onSubmit={(draft) =>
            updateProduct.mutate({
              id: productId,
              name: draft.name,
              tagline: draft.tagline.trim() || null,
              benefits: draft.benefits,
              detailDesignPrice: draft.detailDesignPrice,
              discountCampaigns: draft.discountCampaigns,
              priceOptions: draft.priceOptions,
              previewImageUrl: draft.previewImageUrl,
              previewTemplate: draft.previewTemplate,
              manualBoostsPerDay: draft.manualBoostsPerDay,
              autoBoostsPerDay: draft.autoBoostsPerDay,
              manualBoostCooldownMinutes: draft.manualBoostCooldownMinutes,
            })
          }
          pending={updateProduct.isPending}
          placementKind={placement?.kind}
          submitLabel="수정 저장"
          urgentHidden={exposureQuery.data?.urgentHidden}
        />
      ) : null}
    </div>
  );
}
