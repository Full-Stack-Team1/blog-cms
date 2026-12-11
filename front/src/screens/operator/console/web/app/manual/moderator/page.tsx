// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/manual/moderator/page.tsx (설명 주석 없음)
import type { Metadata } from "@/screens/operator/shims/next";
import { ManualScreen } from "@/screens/operator/console/web/components/op/manual/manual-screen";

export const metadata: Metadata = { title: "운영자 매뉴얼" };

export default function ModeratorManualPage() {
  return <ManualScreen manualKey="moderator" />;
}
