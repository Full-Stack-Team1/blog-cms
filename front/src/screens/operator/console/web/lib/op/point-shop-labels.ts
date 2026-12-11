// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 라벨은 packages/api로 옮겨 native와 공유한다 — web 호출부 import 경로는 유지.
// biome-ignore lint/performance/noBarrelFile: 정본(packages/api) 이전에 따른 경로 호환용 재수출.
export {
  pointShopAudienceLabel,
  pointShopBenefitTypeLabel,
  pointShopBuyerStatusLabel,
  pointShopOrderStatusLabel,
} from "@/screens/operator/console/api/services/op-point-shop-labels";
