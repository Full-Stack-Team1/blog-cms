// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/home-slots/[placementId]/new/page.tsx (설명 주석 없음)
import { useMutation, useQuery } from "@/screens/operator/shims/react-query";
import { useParams, useRouter } from "@/screens/operator/shims/next-navigation";
import { toast } from "sonner";
import { AdProductForm } from "@/screens/operator/console/web/components/op/ad-product-form";
import { orpc } from "@/screens/operator/shims/orpc";

export default function NewAdProductPage() {
  const router = useRouter();
  const params = useParams<{ placementId: string }>();
  // 위치 유형(배너/리스팅)에 맞는 노출 영역만 고르게 하려면 위치를 알아야 한다.
  // 목록과 같은 카탈로그 쿼리를 재사용해 캐시를 공유한다.
  const catalogQuery = useQuery(
    orpc.op.adProducts.listCatalogAdmin.queryOptions()
  );
  const placement = catalogQuery.data?.find((p) => p.id === params.placementId);
  // 급구 섹션이 숨김이면 노출 영역 선택지에서 "급구 채용 리스팅"을 뺀다.
  const exposureQuery = useQuery(
    orpc.op.siteSettings.getExposureSectionConfig.queryOptions()
  );
  const create = useMutation(
    orpc.op.adProducts.createProduct.mutationOptions({
      onSuccess: () => {
        toast.success("광고 상품을 만들었어요.");
        router.push("/moderator/home-slots");
      },
      onError: (error) => toast.error(error.message),
    })
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-5 py-6 md:px-6">
      <h1 className="m-0 font-extrabold text-2xl">광고 상품 추가</h1>
      <AdProductForm
        onSubmit={(draft) =>
          create.mutate({
            placementId: params.placementId,
            name: draft.name,
            tagline: draft.tagline || undefined,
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
        pending={create.isPending}
        placementKind={placement?.kind}
        urgentHidden={exposureQuery.data?.urgentHidden}
      />
    </div>
  );
}
