// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 신고 사유·대상 한국어 라벨. 운영자 콘솔·커뮤니티 상세가 공유한다. 값은 서버 api/reports.ts와 같다.

// 블로그 기준으로 바꿈(docs/dm-chat-design.md D12·R12, 2026-12-08): 사유·대상은 utils/report-reasons.ts 하나에서 가져온다.
// 운영자 화면은 앞으로도 바뀐다 — 바뀌면 그 내용대로 이 파일과 설계서 5장을 같이 고친다.
import {
  REPORT_REASON_LABELS as BLOG_REASON_LABELS,
  REPORT_TARGET_LABELS,
  type ReportReason,
  type ReportTarget,
} from "@/utils/report-reasons";

export type { ReportReason };
export type ReportTargetType = ReportTarget;

export const REPORT_REASON_LABELS: Record<ReportReason, string> = BLOG_REASON_LABELS;

export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = REPORT_TARGET_LABELS;

// 서버는 TS 유니온 밖의 문자열을 런타임에 내려줄 수 있다(브랜치 간 enum 확장 시점 차이).
// 아래 두 헬퍼는 string을 받아 알 수 없는 값에도 중립 폴백("기타")을 반환한다
// — 화면에 DB enum 원값이 그대로 노출되는 것을 막는다.
export function targetTypeLabel(targetType: string): string {
  return REPORT_TARGET_TYPE_LABELS[targetType as ReportTargetType] ?? "기타";
}

export function reportReasonLabel(reason: string): string {
  return REPORT_REASON_LABELS[reason as ReportReason] ?? "기타";
}
