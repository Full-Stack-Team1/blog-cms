// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/home-slots/new/page.tsx (설명 주석 없음)
import { useMutation } from "@/screens/operator/shims/react-query";
import { useRouter } from "@/screens/operator/shims/next-navigation";
import { toast } from "sonner";
import { AdPlacementForm } from "@/screens/operator/console/web/components/op/ad-placement-form";
import { orpc } from "@/screens/operator/shims/orpc";

export default function NewAdPlacementPage() {
  const router = useRouter();
  const createPlacement = useMutation(
    orpc.op.adProducts.createPlacement.mutationOptions({
      onSuccess: () => {
        toast.success("노출 위치를 만들었어요.");
        router.push("/moderator/home-slots");
      },
      onError: (error) => toast.error(error.message),
    })
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-5 py-6 md:px-6">
      <h1 className="m-0 font-extrabold text-2xl">노출 위치 추가</h1>
      <AdPlacementForm
        onSubmit={(draft) =>
          createPlacement.mutate({
            name: draft.name,
            description: draft.description || undefined,
            kind: draft.kind,
          })
        }
        pending={createPlacement.isPending}
      />
    </div>
  );
}
