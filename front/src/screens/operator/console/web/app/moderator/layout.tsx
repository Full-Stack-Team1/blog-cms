// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/layout.tsx (설명 주석 없음)
import type { ReactNode } from "react";
import { ModeratorShell } from "@/screens/operator/console/web/components/op/persona-nav";
import { ResponsiveAppShell } from "@/screens/operator/console/web/components/op/responsive-shell";
import { ModProvider } from "@/screens/operator/console/web/components/op/screens/moderator-context";
import { APP_CONTENT_MAX_W } from "@/screens/operator/console/web/lib/op/layout";
import { MODERATOR_NAV_ITEMS } from "@/screens/operator/console/web/lib/op/moderator-navigation";
import { enforceModeratorAccess } from "@/screens/operator/shims/require-role";

export default async function ModeratorLayout({
  children,
}: {
  children: ReactNode;
}) {
  await enforceModeratorAccess();
  return (
    <ResponsiveAppShell
      // 헤더 바를 채용(/seeker)과 동일한 고정폭으로 정렬한다(콘솔 본문 폭은 그대로).
      contentWidthClassName={APP_CONTENT_MAX_W}
      navItems={MODERATOR_NAV_ITEMS}
      variant="moderator"
    >
      <ModProvider>
        <ModeratorShell>{children}</ModeratorShell>
      </ModProvider>
    </ResponsiveAppShell>
  );
}
