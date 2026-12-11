// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 조직 관리 역할(owner/manager/staff) 표시 라벨. 알림 문구(packages/api)와 web 팀 관리 화면이
// 공유한다. Record<string,string> + 알 수 없는 값에도 중립 폴백(enum 원값 노출 금지).
export const ORGANIZATION_ROLE_LABELS: Record<string, string> = {
  manager: "매니저",
  owner: "소유자",
  staff: "스태프",
};

export function organizationRoleLabel(role: string): string {
  return ORGANIZATION_ROLE_LABELS[role] ?? "구성원";
}
