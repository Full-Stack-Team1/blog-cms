// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 신고 사유 카탈로그 — 신고 UI(safety-kit)가 쓴다. id는 서버 신고 사유(api/reports.ts)와 같다.

import type { ReportReason } from "@/screens/operator/console/web/lib/op/types";

// 블로그 사유(D12)로 바꿈. 심각도: 음란·개인정보·불법은 high, 스팸·욕설·저작권은 mid, 기타는 low.
import { REPORT_REASONS as BLOG_REASONS, URGENT_REPORT_REASONS } from "@/utils/report-reasons";

export const REPORT_REASONS: ReportReason[] = BLOG_REASONS.map((r) => ({
  id: r.id,
  label: r.label,
  sev: URGENT_REPORT_REASONS.has(r.id) ? "high" : r.id === "other" ? "low" : "mid",
}));
