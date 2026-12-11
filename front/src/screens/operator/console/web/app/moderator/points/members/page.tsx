// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/points/members/page.tsx (설명 주석 없음)
import { redirect } from "@/screens/operator/shims/next-navigation";

// 포인트 관리 화면은 출석 관리로 통합됐다. 기존 북마크·링크는 그대로 흡수된 화면으로 보낸다.
export default function ModeratorPointMembersPage() {
  redirect("/moderator/activity");
}
