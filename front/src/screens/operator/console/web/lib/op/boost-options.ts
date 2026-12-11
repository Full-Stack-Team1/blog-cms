// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 정본은 packages/api 서비스에 있다(web·native 공용). 웹 소비처의 import 경로를
// 유지하기 위한 재수출만 남긴다.
// biome-ignore lint/performance/noBarrelFile: 정본(packages/api) 이전에 따른 경로 호환용 재수출.
export {
  formatBoostOptionSpec,
  JOB_BOOST_OPTION_TYPE_LABELS,
  type JobBoostOptionTypeKey,
} from "@/screens/operator/console/api/services/op-job-boost";
