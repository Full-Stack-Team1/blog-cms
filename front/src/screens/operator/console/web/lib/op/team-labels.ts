// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 조직 역할·멤버/초대 상태 enum의 한글 표시 라벨. 팀 관리 화면(team-member-list)과
// 운영자 팀 합류 승인(moderator/team-invites)이 공유한다. moderation-labels.ts와 동일 패턴:
// Record<string, string> + string 입력 + 알 수 없는 값에도 안전한 중립 폴백(enum 원값 노출 금지).

// biome-ignore lint/performance/noBarrelFile: 정본(packages/api) 이전에 따른 경로 호환용 재수출.
export {
  ORGANIZATION_ROLE_LABELS,
  organizationRoleLabel,
} from "@/screens/operator/console/api/services/op-team-labels";

// 멤버·초대 상태(member.status / invitation.status).
export const MEMBER_STATUS_LABELS: Record<string, string> = {
  accepted: "수락됨",
  active: "활성",
  cancelled: "취소",
  expired: "만료",
  pending: "운영자 승인 대기",
  rejected: "반려됨",
};

export function memberStatusLabel(status: string): string {
  return MEMBER_STATUS_LABELS[status] ?? "상태 확인 필요";
}
